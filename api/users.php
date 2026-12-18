<?php
require __DIR__ . '/../config/db.php';

$admin = requireAdmin();
$method = $_SERVER['REQUEST_METHOD'];

function usernameTaken(string $username, int $exceptId = 0): bool
{
    $stmt = db()->prepare('SELECT COUNT(*) FROM users WHERE username = ? AND id <> ?');
    $stmt->execute([$username, $exceptId]);
    return (int) $stmt->fetchColumn() > 0;
}

function checkRole(string $role): void
{
    if (!in_array($role, ['admin', 'staff'], true)) {
        fail('Role must be admin or staff.');
    }
}

function checkPassword(string $password): void
{
    if (strlen($password) < 6) {
        fail('Password needs at least 6 characters.');
    }
}

if ($method === 'GET') {
    respond(db()->query(
        'SELECT id, name, username, role, is_active, created_at FROM users ORDER BY name'
    )->fetchAll());
}

if ($method === 'POST') {
    $data = input();
    $name = trim($data['name'] ?? '');
    $username = trim($data['username'] ?? '');
    $role = $data['role'] ?? 'staff';
    $password = $data['password'] ?? '';

    if ($name === '' || $username === '') {
        fail('Name and username are required.');
    }
    checkRole($role);
    checkPassword($password);
    if (usernameTaken($username)) {
        fail('That username is already used.');
    }

    db()->prepare('INSERT INTO users (name, username, password_hash, role) VALUES (?, ?, ?, ?)')
        ->execute([$name, $username, password_hash($password, PASSWORD_DEFAULT), $role]);

    respond(['id' => (int) db()->lastInsertId()], 201);
}

if ($method === 'PUT') {
    $data = input();
    $id = (int) ($data['id'] ?? 0);
    $name = trim($data['name'] ?? '');
    $role = $data['role'] ?? 'staff';
    $isActive = empty($data['is_active']) ? 0 : 1;

    if ($name === '') {
        fail('Name is required.');
    }
    checkRole($role);
    if ($id === $admin['id'] && ($role !== 'admin' || !$isActive)) {
        fail('You cannot demote or disable your own account.');
    }

    db()->prepare('UPDATE users SET name = ?, role = ?, is_active = ? WHERE id = ?')
        ->execute([$name, $role, $isActive, $id]);

    if (!empty($data['password'])) {
        checkPassword($data['password']);
        db()->prepare('UPDATE users SET password_hash = ? WHERE id = ?')
            ->execute([password_hash($data['password'], PASSWORD_DEFAULT), $id]);
    }

    respond(['ok' => true]);
}

fail('Method not allowed.', 405);
