<?php
require __DIR__ . '/../config/db.php';

$user = requireLogin();
$isAdmin = $user['role'] === 'admin';
$type = $_GET['type'] ?? 'dashboard';
$from = $_GET['from'] ?? date('Y-m-d');
$to = $_GET['to'] ?? $from;

function rows(string $sql, array $params = []): array
{
    $stmt = db()->prepare($sql);
    $stmt->execute($params);
    return $stmt->fetchAll();
}

function hideProfit(array $rows, bool $isAdmin): array
{
    if ($isAdmin) {
        return $rows;
    }
    return array_map(function ($row) {
        unset($row['profit']);
        return $row;
    }, $rows);
}

const PROFIT = 'SUM(i.qty * (i.unit_price - i.unit_cost))';

if ($type === 'dashboard') {
    $today = date('Y-m-d');

    $summary = rows(
        'SELECT COUNT(DISTINCT s.id) AS transactions,
                COALESCE(SUM(i.qty * i.unit_price), 0) AS revenue,
                COALESCE(' . PROFIT . ', 0) AS profit
         FROM sales s JOIN sale_items i ON i.sale_id = s.id
         WHERE DATE(s.created_at) = ?',
        [$today]
    );

    respond([
        'today' => hideProfit($summary, $isAdmin)[0],
        'pending_purchases' => (int) db()->query("SELECT COUNT(*) FROM purchase_requests WHERE status = 'pending'")->fetchColumn(),
        'low_stock' => rows('SELECT * FROM low_stock ORDER BY stock_qty, name LIMIT 10'),
        'low_stock_count' => (int) db()->query('SELECT COUNT(*) FROM low_stock')->fetchColumn(),
    ]);
}

if ($type === 'sales') {
    $daily = rows(
        'SELECT DATE(s.created_at) AS day,
                COUNT(DISTINCT s.id) AS transactions,
                SUM(i.qty * i.unit_price) AS revenue,
                ' . PROFIT . ' AS profit
         FROM sales s JOIN sale_items i ON i.sale_id = s.id
         WHERE DATE(s.created_at) BETWEEN ? AND ?
         GROUP BY day ORDER BY day',
        [$from, $to]
    );

    $topProducts = rows(
        'SELECT p.name, SUM(i.qty) AS qty_sold, SUM(i.qty * i.unit_price) AS revenue
         FROM sale_items i
         JOIN sales s ON s.id = i.sale_id
         JOIN products p ON p.id = i.product_id
         WHERE DATE(s.created_at) BETWEEN ? AND ?
         GROUP BY p.id ORDER BY qty_sold DESC LIMIT 5',
        [$from, $to]
    );

    respond(['daily' => hideProfit($daily, $isAdmin), 'top_products' => $topProducts]);
}

if ($type === 'movements') {
    $productId = (int) ($_GET['product_id'] ?? 0);

    respond(rows(
        'SELECT m.created_at, m.type, m.qty_change, m.note, p.name AS product_name, u.name AS user_name
         FROM stock_movements m
         JOIN products p ON p.id = m.product_id
         JOIN users u ON u.id = m.user_id
         WHERE ? = 0 OR m.product_id = ?
         ORDER BY m.id DESC LIMIT 100',
        [$productId, $productId]
    ));
}

fail('Unknown report type.');
