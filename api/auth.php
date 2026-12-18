<?php
require __DIR__ . '/../config/db.php';

switch ($_SERVER['REQUEST_METHOD']) {
    case 'GET':
        respond(requireLogin());

    case 'POST':
        $data = input();
        $stmt = db()->prepare('SELECT * FROM users WHERE username = ? AND is_active = 1');
        $stmt->execute([trim($data['username'] ?? '')]);
        $user = $stmt->fetch();

        if (!$user || !password_verify($data['password'] ?? '', $user['password_hash'])) {
            fail('Wrong username or password.', 401);
        }

        session_regenerate_id(true);
        $_SESSION['user'] = [
            'id' => (int) $user['id'],
            'name' => $user['name'],
            'username' => $user['username'],
            'role' => $user['role'],
        ];
        respond($_SESSION['user']);

    case 'DELETE':
        $_SESSION = [];
        session_destroy();
        respond(['ok' => true]);

    default:
        fail('Method not allowed.', 405);
}
