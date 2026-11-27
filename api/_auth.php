
<?php

require_once __DIR__ . '/db.php';

// Start login session.
function start_api_session(): void {
    if (session_status() === PHP_SESSION_NONE) {
        session_set_cookie_params([
            'httponly' => true,
            'samesite' => 'Lax',
            'secure' => !empty($_SERVER['HTTPS'])
                && $_SERVER['HTTPS'] !== 'off'
        ]);

        session_start();
    }
}

// Get logged-in user.
function current_user(): ?array {
    start_api_session();

    return $_SESSION['user'] ?? null;
}

// Require login.
function require_login(): array {
    $user = current_user();

    if (!$user) {
        json_out([
            'error' => 'Please log in first'
        ], 401);
    }

    return $user;
}

// Require specific role.
function require_role(string ...$roles): array {
    $user = require_login();

    if (!in_array($user['role'] ?? '', $roles, true)) {
        json_out([
            'error' => 'You are not allowed to perform this action'
        ], 403);
    }

    return $user;
}
