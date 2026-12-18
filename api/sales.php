<?php
require __DIR__ . '/../config/stock.php';

$user = requireLogin();
$method = $_SERVER['REQUEST_METHOD'];

if ($method === 'GET') {
    if (isset($_GET['id'])) {
        $sale = db()->prepare(
            'SELECT s.id, s.total, s.created_at, u.name AS cashier
             FROM sales s JOIN users u ON u.id = s.user_id
             WHERE s.id = ?'
        );
        $sale->execute([(int) $_GET['id']]);

        $items = db()->prepare(
            'SELECT p.name, i.qty, i.unit_price, i.qty * i.unit_price AS subtotal
             FROM sale_items i JOIN products p ON p.id = i.product_id
             WHERE i.sale_id = ?'
        );
        $items->execute([(int) $_GET['id']]);

        respond(['sale' => $sale->fetch(), 'items' => $items->fetchAll()]);
    }

    $from = $_GET['from'] ?? date('Y-m-d');
    $to = $_GET['to'] ?? $from;

    $stmt = db()->prepare(
        'SELECT s.id, s.total, s.created_at, u.name AS cashier,
                (SELECT SUM(qty) FROM sale_items WHERE sale_id = s.id) AS item_count
         FROM sales s JOIN users u ON u.id = s.user_id
         WHERE DATE(s.created_at) BETWEEN ? AND ?
         ORDER BY s.id DESC'
    );
    $stmt->execute([$from, $to]);
    respond($stmt->fetchAll());
}

if ($method === 'POST') {
    $quantities = [];
    foreach (input()['items'] ?? [] as $item) {
        $productId = (int) ($item['product_id'] ?? 0);
        $qty = (int) ($item['qty'] ?? 0);

        if ($productId <= 0 || $qty <= 0) {
            fail('Each item needs a product and a quantity above zero.');
        }
        $quantities[$productId] = ($quantities[$productId] ?? 0) + $qty;
    }

    if (!$quantities) {
        fail('The cart is empty.');
    }
    ksort($quantities);

    $result = inTransaction(function () use ($quantities, $user) {
        db()->prepare('INSERT INTO sales (user_id, total) VALUES (?, 0)')->execute([$user['id']]);
        $saleId = (int) db()->lastInsertId();

        $findProduct = db()->prepare(
            'SELECT selling_price, cost_price FROM products WHERE id = ? AND is_active = 1 FOR UPDATE'
        );
        $addItem = db()->prepare(
            'INSERT INTO sale_items (sale_id, product_id, qty, unit_price, unit_cost) VALUES (?, ?, ?, ?, ?)'
        );

        $total = 0;
        foreach ($quantities as $productId => $qty) {
            $findProduct->execute([$productId]);
            $product = $findProduct->fetch();

            if (!$product) {
                throw new RuntimeException('Product not found.');
            }

            $addItem->execute([$saleId, $productId, $qty, $product['selling_price'], $product['cost_price']]);
            changeStock($productId, -$qty, 'sale', $user['id'], 'Sale #' . $saleId);
            $total += $product['selling_price'] * $qty;
        }

        db()->prepare('UPDATE sales SET total = ? WHERE id = ?')->execute([$total, $saleId]);
        return ['id' => $saleId, 'total' => round($total, 2)];
    });

    respond($result, 201);
}

fail('Method not allowed.', 405);
