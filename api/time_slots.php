
<?php

require_once __DIR__ . '/_auth.php';

$method = $_SERVER['REQUEST_METHOD'];

if ($method === 'GET') {
    require_login();
} elseif (in_array($method, ['POST', 'PUT', 'DELETE'], true)) {
    require_role('host_staff');
}

$id = isset($_GET['id']) ? (int)$_GET['id'] : 0;

switch ($method) {

    case 'GET':

        json_out(db()->query(
            'SELECT id, slot_name, start_time, end_time
             FROM time_slots
             ORDER BY start_time ASC'
        )->fetchAll());

    case 'POST':

        $data = json_in();

        $name = trim((string)($data['slot_name'] ?? ''));
        $start = (string)($data['start_time'] ?? '');
        $end = (string)($data['end_time'] ?? '');

        if ($name === '' || $start === '' || $end === '') {
            json_out(['error' => 'All fields are required'], 422);
        }

        if (!preg_match('/^(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/', $start) ||
            !preg_match('/^(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/', $end)) {
            json_out(['error' => 'Invalid time format'], 422);
        }

        if ($end <= $start) {
            json_out(['error' => 'End time must be later than start time'], 422);
        }

        $stmt = db()->prepare(
            'INSERT INTO time_slots
             (slot_name, start_time, end_time)
             VALUES (?, ?, ?)'
        );

        $stmt->execute([$name, $start, $end]);

        json_out([
            'message' => 'Time slot created',
            'id' => (int)db()->lastInsertId()
        ], 201);

    case 'PUT':

        if ($id < 1) {
            json_out(['error' => 'Valid slot ID is required'], 400);
        }

        $data = json_in();

        $name = trim((string)($data['slot_name'] ?? ''));
        $start = (string)($data['start_time'] ?? '');
        $end = (string)($data['end_time'] ?? '');

        if ($name === '' || $start === '' || $end === '') {
            json_out(['error' => 'All fields are required'], 422);
        }

        if (!preg_match('/^(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/', $start) ||
            !preg_match('/^(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/', $end)) {
            json_out(['error' => 'Invalid time format'], 422);
        }

        if ($end <= $start) {
            json_out(['error' => 'End time must be later than start time'], 422);
        }

        $stmt = db()->prepare(
            'UPDATE time_slots
             SET slot_name = ?, start_time = ?, end_time = ?
             WHERE id = ?'
        );

        $stmt->execute([$name, $start, $end, $id]);

        if ($stmt->rowCount() === 0) {
            $check = db()->prepare(
                'SELECT id FROM time_slots WHERE id = ?'
            );
            $check->execute([$id]);

            if (!$check->fetch()) {
                json_out(['error' => 'Time slot not found'], 404);
            }
        }

        json_out(['message' => 'Time slot updated']);

    case 'DELETE':

        if ($id < 1) {
            json_out(['error' => 'Valid slot ID is required'], 400);
        }

        $stmt = db()->prepare(
            'DELETE FROM time_slots WHERE id = ?'
        );

        try {
            $stmt->execute([$id]);
        } catch (PDOException $e) {
            if ($e->getCode() === '23000') {
                json_out([
                    'error' => 'Cannot delete a time slot used by reservations'
                ], 409);
            }
            throw $e;
        }

        if ($stmt->rowCount() === 0) {
            json_out(['error' => 'Time slot not found'], 404);
        }

        json_out(['message' => 'Time slot deleted']);

    default:

        json_out(['error' => 'Method not allowed'], 405);
}
