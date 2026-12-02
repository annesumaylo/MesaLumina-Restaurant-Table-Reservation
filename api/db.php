<?php
declare(strict_types=1);

// Load database configuration.
function load_config(): array {
    $server = __DIR__ . '/../../config.php';
    $local = __DIR__ . '/config.local.php';

    if (is_file($server)) {
        return require $server;
    }

    if (is_file($local)) {
        return require $local;
    }

    json_out([
        'error' => 'Database configuration not found.'
    ], 500);
}

// Connect to MySQL.
function db(): PDO {
    static $pdo = null;

    if ($pdo instanceof PDO) {
        return $pdo;
    }

    $c = load_config();

    $pdo = new PDO(
        "mysql:host={$c['db_host']};dbname={$c['db_name']};charset=utf8mb4",
        $c['db_user'],
        $c['db_pass'],
        [
            PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
            PDO::ATTR_EMULATE_PREPARES => false
        ]
    );

    return $pdo;
}

// Send JSON response.
function json_out($data, int $status = 200): void {
    http_response_code($status);

    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');

    echo json_encode($data);
    exit;
}

// Read JSON request body.
function json_in(): array {
    $data = json_decode(
        file_get_contents('php://input') ?: '',
        true
    );

    return is_array($data) ? $data : [];
}

// Handle unexpected server errors.
set_exception_handler(function (Throwable $e) {
    error_log(
        $e->getMessage() . ' in ' .
        $e->getFile() . ':' . $e->getLine()
    );

    json_out([
        'error' => 'Server error'
    ], 500);
});
