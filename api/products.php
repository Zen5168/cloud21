<?php
require __DIR__ . '/../config/stock.php';

$user = requireLogin();
$method = $_SERVER['REQUEST_METHOD'];

function skuTaken(string $sku, int $exceptId = 0): bool
{
    $stmt = db()->prepare('SELECT COUNT(*) FROM products WHERE sku = ? AND id <> ?');
    $stmt->execute([$sku, $exceptId]);
    return (int) $stmt->fetchColumn() > 0;
}

function productFields(array $d, int $exceptId = 0): array
{
    $sku = trim($d['sku'] ?? '');
    $name = trim($d['name'] ?? '');
    $cost = (float) ($d['cost_price'] ?? 0);
    $price = (float) ($d['selling_price'] ?? 0);
    $reorder = (int) ($d['reorder_level'] ?? 5);

    if ($sku === '' || $name === '') {
        fail('SKU and name are required.');
    }
    if ($cost < 0 || $price < 0 || $reorder < 0) {
        fail('Prices and reorder level cannot be negative.');
    }
    if (skuTaken($sku, $exceptId)) {
        fail('That SKU is already used.');
    }

    return [
        $sku,
        $name,
        ($d['category_id'] ?? null) ?: null,
        ($d['supplier_id'] ?? null) ?: null,
        $cost,
        $price,
        $reorder,
    ];
}

if ($method === 'GET') {
    if (isset($_GET['lookups'])) {
        respond([
            'categories' => db()->query('SELECT id, name FROM categories ORDER BY name')->fetchAll(),
            'suppliers' => db()->query('SELECT id, name FROM suppliers ORDER BY name')->fetchAll(),
        ]);
    }

    $sql = 'SELECT p.*, c.name AS category_name, s.name AS supplier_name
            FROM products p
            LEFT JOIN categories c ON c.id = p.category_id
            LEFT JOIN suppliers s ON s.id = p.supplier_id
            WHERE p.is_active = 1';
    $params = [];

    if (!empty($_GET['q'])) {
        $sql .= ' AND (p.name LIKE ? OR p.sku LIKE ?)';
        $like = '%' . $_GET['q'] . '%';
        $params = [$like, $like];
    }
    if (isset($_GET['low'])) {
        $sql .= ' AND p.stock_qty <= p.reorder_level';
    }

    $stmt = db()->prepare($sql . ' ORDER BY p.name');
    $stmt->execute($params);
    respond($stmt->fetchAll());
}

if ($method === 'POST') {
    requireAdmin();
    $data = input();
    $fields = productFields($data);
    $initialStock = max(0, (int) ($data['stock_qty'] ?? 0));

    $id = inTransaction(function () use ($fields, $initialStock, $user) {
        $stmt = db()->prepare(
            'INSERT INTO products (sku, name, category_id, supplier_id, cost_price, selling_price, reorder_level)
             VALUES (?, ?, ?, ?, ?, ?, ?)'
        );
        $stmt->execute($fields);
        $id = (int) db()->lastInsertId();
        changeStock($id, $initialStock, 'adjustment', $user['id'], 'Initial stock');
        return $id;
    });

    respond(['id' => $id], 201);
}

if ($method === 'PUT') {
    requireAdmin();
    $data = input();
    $id = (int) ($data['id'] ?? 0);

    $stmt = db()->prepare(
        'UPDATE products
         SET sku = ?, name = ?, category_id = ?, supplier_id = ?, cost_price = ?, selling_price = ?, reorder_level = ?
         WHERE id = ?'
    );
    $stmt->execute([...productFields($data, $id), $id]);
    respond(['ok' => true]);
}

if ($method === 'PATCH') {
    $data = input();
    $id = (int) ($data['id'] ?? 0);
    $counted = (int) ($data['counted'] ?? -1);
    $note = trim($data['note'] ?? '');

    if ($counted < 0 || $note === '') {
        fail('Enter the counted quantity and a reason.');
    }

    $difference = inTransaction(function () use ($id, $counted, $note, $user) {
        $stmt = db()->prepare('SELECT stock_qty FROM products WHERE id = ? FOR UPDATE');
        $stmt->execute([$id]);
        $current = $stmt->fetchColumn();

        if ($current === false) {
            throw new RuntimeException('Product not found.');
        }

        $difference = $counted - (int) $current;
        changeStock($id, $difference, 'adjustment', $user['id'], $note);
        return $difference;
    });

    respond(['difference' => $difference]);
}

if ($method === 'DELETE') {
    requireAdmin();
    $stmt = db()->prepare('UPDATE products SET is_active = 0 WHERE id = ?');
    $stmt->execute([(int) ($_GET['id'] ?? 0)]);
    respond(['ok' => true]);
}

fail('Method not allowed.', 405);
