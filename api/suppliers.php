<?php
require __DIR__ . '/../config/db.php';

requireLogin();
$method = $_SERVER['REQUEST_METHOD'];

function supplierFields(array $data): array
{
    $name = trim($data['name'] ?? '');
    if ($name === '') {
        fail('Supplier name is required.');
    }
    return [$name, trim($data['contact'] ?? '') ?: null];
}

if ($method === 'GET') {
    respond(db()->query('SELECT id, name, contact FROM suppliers ORDER BY name')->fetchAll());
}

requireAdmin();

if ($method === 'POST') {
    db()->prepare('INSERT INTO suppliers (name, contact) VALUES (?, ?)')->execute(supplierFields(input()));
    respond(['id' => (int) db()->lastInsertId()], 201);
}

if ($method === 'PUT') {
    $data = input();
    db()->prepare('UPDATE suppliers SET name = ?, contact = ? WHERE id = ?')
        ->execute([...supplierFields($data), (int) ($data['id'] ?? 0)]);
    respond(['ok' => true]);
}

if ($method === 'DELETE') {
    db()->prepare('DELETE FROM suppliers WHERE id = ?')->execute([(int) ($_GET['id'] ?? 0)]);
    respond(['ok' => true]);
}

fail('Method not allowed.', 405);
