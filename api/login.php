<?php
declare(strict_types=1);

require_once __DIR__ . '/_auth.php';

// Allow POST requests only.
if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    json_out([
        'error' => 'Method not allowed'
    ], 405);
}

// Read login information.
$data = json_in();

$email = trim($data['email'] ?? '');
$password = $data['password'] ?? '';

// Validate input.
if ($email === '' || $password === '') {
    json_out([
        'error' => 'Email and password are required'
    ], 422);
}

try {
    // Find user by email.
    $stmt = db()->prepare(
        'SELECT id, name, email, password, role, created_at
         FROM users
         WHERE email = :email
         LIMIT 1'
    );

    $stmt->execute([
        ':email' => $email
    ]);

    $user = $stmt->fetch();

    // Verify password.
    if (!$user || !password_verify($password, $user['password'])) {
        json_out([
            'error' => 'Invalid email or password'
        ], 401);
    }

    // Start authenticated session.
    start_api_session();
    session_regenerate_id(true);

    // Store user information in session.
    $_SESSION['user'] = [
        'id' => $user['id'],
        'name' => $user['name'],
        'email' => $user['email'],
        'role' => $user['role']
    ];

    // Return successful login.
    json_out([
        'success' => true,
        'message' => 'Login successful',
        'user' => $_SESSION['user']
    ]);

} catch (Throwable $e) {
    error_log($e->getMessage());

    json_out([
        'error' => 'Unable to process login'
    ], 500);
}
