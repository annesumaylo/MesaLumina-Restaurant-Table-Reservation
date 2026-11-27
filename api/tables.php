
<?php

require_once __DIR__ . '/_auth.php';

$user = require_role('host_staff');

$method = $_SERVER['REQUEST_METHOD'];
$id = isset($_GET['id']) ? (int)$_GET['id'] : 0;

switch ($method) {

    case 'GET':

        $stmt = db()->query(
            'SELECT id, table_number, seat_count, status
             FROM restaurant_tables
             ORDER BY id ASC'
        );

        json_out($stmt->fetchAll());

    case 'POST':

        $data = json_in();

        $number = trim((string)($data['table_number'] ?? ''));
        $seats = filter_var(
            $data['seat_count'] ?? null,
            FILTER_VALIDATE_INT
        );
        $status = $data['status'] ?? 'available';

        if ($number === '' || !$seats || $seats < 1) {
            json_out(['error' => 'Valid table number and seat count are required'], 422);
        }

        if (!in_array($status, ['available', 'maintenance'], true)) {
            json_out(['error' => 'Invalid table status'], 422);
        }

        $stmt = db()->prepare(
            'INSERT INTO restaurant_tables
             (table_number, seat_count, status)
             VALUES (?, ?, ?)'
        );

        try {
            $stmt->execute([$number, $seats, $status]);
        } catch (PDOException $e) {
            if ($e->getCode() === '23000') {
                json_out(['error' => 'Table number already exists'], 409);
            }
            throw $e;
        }

        json_out([
            'message' => 'Table created',
            'id' => (int)db()->lastInsertId()
        ], 201);

    case 'PUT':

        if ($id < 1) {
            json_out(['error' => 'Valid table ID is required'], 400);
        }

        $data = json_in();

        $number = trim((string)($data['table_number'] ?? ''));
        $seats = filter_var(
            $data['seat_count'] ?? null,
            FILTER_VALIDATE_INT
        );
        $status = $data['status'] ?? '';

        if ($number === '' || !$seats || $seats < 1) {
            json_out(['error' => 'Valid table number and seat count are required'], 422);
        }

        if (!in_array($status, ['available', 'maintenance'], true)) {
            json_out(['error' => 'Invalid table status'], 422);
        }

        $stmt = db()->prepare(
            'UPDATE restaurant_tables
             SET table_number = ?, seat_count = ?, status = ?
             WHERE id = ?'
        );

        try {
            $stmt->execute([$number, $seats, $status, $id]);
        } catch (PDOException $e) {
            if ($e->getCode() === '23000') {
                json_out(['error' => 'Table number already exists'], 409);
            }
            throw $e;
        }

        if ($stmt->rowCount() === 0) {
            $check = db()->prepare(
                'SELECT id FROM restaurant_tables WHERE id = ?'
            );
            $check->execute([$id]);

            if (!$check->fetch()) {
                json_out(['error' => 'Table not found'], 404);
            }
        }

        json_out(['message' => 'Table updated']);

    case 'DELETE':

        if ($id < 1) {
            json_out(['error' => 'Valid table ID is required'], 400);
        }

        $stmt = db()->prepare(
            'DELETE FROM restaurant_tables WHERE id = ?'
        );

        try {
            $stmt->execute([$id]);
        } catch (PDOException $e) {
            if ($e->getCode() === '23000') {
                json_out([
                    'error' => 'Cannot delete a table used by reservations'
                ], 409);
            }
            throw $e;
        }

        if ($stmt->rowCount() === 0) {
            json_out(['error' => 'Table not found'], 404);
        }

        json_out(['message' => 'Table deleted']);

    default:

        json_out(['error' => 'Method not allowed'], 405);
}
