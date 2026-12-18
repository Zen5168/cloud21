<?php
require __DIR__ . '/../config/stock.php';

$user = requireLogin();
$method = $_SERVER['REQUEST_METHOD'];

if ($method === 'GET') {
    $sql = 'SELECT r.id, r.qty, r.status, r.created_at, r.received_at,
                   p.sku, p.name AS product_name, p.supplier_id, u.name AS requested_by
            FROM purchase_requests r
            JOIN products p ON p.id = r.product_id
            JOIN users u ON u.id = r.requested_by';
    $params = [];

    if (!empty($_GET['status'])) {
        $sql .= ' WHERE r.status = ?';
        $params = [$_GET['status']];
    }

    $stmt = db()->prepare($sql . " ORDER BY r.status = 'pending' DESC, r.id DESC");
    $stmt->execute($params);
    respond($stmt->fetchAll());
}

if ($method === 'POST') {
    $data = input();
    $productId = (int) ($data['product_id'] ?? 0);
    $qty = (int) ($data['qty'] ?? 0);

    if ($qty <= 0) {
        fail('Quantity must be above zero.');
    }

    $exists = db()->prepare('SELECT COUNT(*) FROM products WHERE id = ? AND is_active = 1');
    $exists->execute([$productId]);
    if (!$exists->fetchColumn()) {
        fail('Product not found.');
    }

    db()->prepare('INSERT INTO purchase_requests (product_id, qty, requested_by) VALUES (?, ?, ?)')
        ->execute([$productId, $qty, $user['id']]);

    respond(['id' => (int) db()->lastInsertId()], 201);
}

if ($method === 'PATCH') {
    $data = input();
    $id = (int) ($data['id'] ?? 0);
    $status = $data['status'] ?? '';

    if (!in_array($status, ['received', 'cancelled'], true)) {
        fail('Status must be received or cancelled.');
    }
    if ($status === 'cancelled') {
        requireAdmin();
    }

    inTransaction(function () use ($id, $status, $user) {
        $stmt = db()->prepare('SELECT product_id, qty, status FROM purchase_requests WHERE id = ? FOR UPDATE');
        $stmt->execute([$id]);
        $request = $stmt->fetch();

        if (!$request) {
            throw new RuntimeException('Request not found.');
        }
        if ($request['status'] !== 'pending') {
            throw new RuntimeException('This request is already ' . $request['status'] . '.');
        }

        if ($status === 'received') {
            changeStock($request['product_id'], $request['qty'], 'restock', $user['id'], 'Purchase request #' . $id);
        }

        db()->prepare(
            "UPDATE purchase_requests SET status = ?, received_at = IF(? = 'received', NOW(), NULL) WHERE id = ?"
        )->execute([$status, $status, $id]);
    });

    respond(['ok' => true]);
}

fail('Method not allowed.', 405);
