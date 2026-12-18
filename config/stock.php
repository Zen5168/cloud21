<?php
require_once __DIR__ . '/db.php';

function changeStock(int $productId, int $change, string $type, int $userId, ?string $note = null): void
{
    if ($change === 0) {
        return;
    }

    $update = db()->prepare(
        'UPDATE products SET stock_qty = stock_qty + ? WHERE id = ? AND stock_qty + ? >= 0'
    );
    $update->execute([$change, $productId, $change]);

    if ($update->rowCount() === 0) {
        throw new RuntimeException('Not enough stock or product not found.');
    }

    $log = db()->prepare(
        'INSERT INTO stock_movements (product_id, user_id, type, qty_change, note) VALUES (?, ?, ?, ?, ?)'
    );
    $log->execute([$productId, $userId, $type, $change, $note]);
}

function inTransaction(callable $work)
{
    $pdo = db();
    $pdo->beginTransaction();

    try {
        $result = $work();
        $pdo->commit();
        return $result;
    } catch (RuntimeException $e) {
        $pdo->rollBack();
        fail($e->getMessage());
    } catch (Throwable $e) {
        $pdo->rollBack();
        throw $e;
    }
}
