
<?php

require_once __DIR__ . '/_auth.php';
require_once __DIR__ . '/_rules.php';

$method = $_SERVER['REQUEST_METHOD'];
$id = isset($_GET['id']) ? (int)$_GET['id'] : 0;

switch ($method) {

    // =====================================
    // GET: VIEW RESERVATIONS
    // =====================================

    case 'GET':

        $user = require_login();

        if ($user['role'] === 'host_staff') {

            $stmt = db()->query(
                "SELECT r.*, u.name AS diner_name,
                        t.table_number, ts.slot_name,
ts.start_time,
ts.end_time
                 FROM reservations r
                 JOIN users u ON r.diner_id = u.id
                 JOIN restaurant_tables t ON r.table_id = t.id
                 JOIN time_slots ts ON r.slot_id = ts.id
                 ORDER BY r.reservation_date DESC, r.id DESC"
            );

            json_out($stmt->fetchAll());
        }

        $stmt = db()->prepare(
            "SELECT r.*, t.table_number, ts.slot_name,
ts.start_time,
ts.end_time
             FROM reservations r
             JOIN restaurant_tables t ON r.table_id = t.id
             JOIN time_slots ts ON r.slot_id = ts.id
             WHERE r.diner_id = ?
             ORDER BY r.reservation_date DESC, r.id DESC"
        );

        $stmt->execute([$user['id']]);

        json_out($stmt->fetchAll());


    // =====================================
    // POST: CREATE RESERVATION
    // =====================================

    case 'POST':

        $user = require_role('diner');

        $data = validate_reservation_input(json_in());

        $pdo = db();

        try {

            $pdo->beginTransaction();

            // Confirm the selected time slot exists.
            $slotCheck = $pdo->prepare(
                'SELECT id FROM time_slots WHERE id = ?'
            );

            $slotCheck->execute([$data['slot_id']]);

            if (!$slotCheck->fetch()) {
                $pdo->rollBack();

                json_out([
                    'error' => 'Selected time slot does not exist'
                ], 422);
            }

// Check if this diner already has an active reservation
// for the same date and time slot.
if (check_duplicate_diner_reservation(
    $pdo,
    (int)$user['id'],
    $data['reservation_date'],
    (int)$data['slot_id']
)) {
    $pdo->rollBack();

    json_out([
        'error' => 'You already have a reservation for this date and time slot. Please choose another available time slot.'
    ], 409);
}

            // Find the smallest suitable available table.
            $table = find_smallest_available_table(
                $pdo,
                $data['party_size'],
                $data['slot_id'],
                $data['reservation_date']
            );

            if (!$table) {
                $pdo->rollBack();

                json_out([
                    'error' => 'No suitable table is available for this date and time slot'
                ], 409);
            }

            // Save the reservation.
            $stmt = $pdo->prepare(
                "INSERT INTO reservations
                 (diner_id, table_id, slot_id, party_size,
                  reservation_date, status)
                 VALUES (?, ?, ?, ?, ?, 'pending')"
            );

            $stmt->execute([
                $user['id'],
                $table['id'],
                $data['slot_id'],
                $data['party_size'],
                $data['reservation_date']
            ]);

            $reservationId = (int)$pdo->lastInsertId();

            $pdo->commit();

            json_out([
                'message' => 'Reservation created successfully',
                'reservation_id' => $reservationId,
                'assigned_table' => $table['table_number'],
                'seat_count' => (int)$table['seat_count'],
                'party_size' => $data['party_size'],
                'reservation_date' => $data['reservation_date'],
                'slot_id' => $data['slot_id'],
                'status' => 'pending'
            ], 201);

        } catch (Throwable $e) {

            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }

            throw $e;
        }


    // =====================================
    // PUT: UPDATE OR CANCEL RESERVATION
    // =====================================

    case 'PUT':

        if ($id < 1) {
            json_out([
                'error' => 'Valid reservation ID is required'
            ], 400);
        }

        $user = require_login();

        $data = json_in();

        $check = db()->prepare(
            'SELECT * FROM reservations WHERE id = ?'
        );

        $check->execute([$id]);

        $reservation = $check->fetch();

        if (!$reservation) {
            json_out([
                'error' => 'Reservation not found'
            ], 404);
        }

        // Diner can cancel only their own reservation.
        if ($user['role'] === 'diner') {

            if ((int)$reservation['diner_id'] !== (int)$user['id']) {
                json_out([
                    'error' => 'You can only cancel your own reservation'
                ], 403);
            }

            if (($data['status'] ?? '') !== 'cancelled') {
                json_out([
                    'error' => 'Diners can only cancel reservations'
                ], 403);
            }

            if (in_array(
                $reservation['status'],
                ['cancelled', 'arrived', 'no_show'],
                true
            )) {
                json_out([
                    'error' => 'This reservation cannot be cancelled'
                ], 409);
            }

            $stmt = db()->prepare(
                "UPDATE reservations
                 SET status = 'cancelled'
                 WHERE id = ? AND diner_id = ?"
            );

            $stmt->execute([$id, $user['id']]);

            json_out([
                'message' => 'Reservation cancelled successfully'
            ]);
        }

        // Only Host Staff can update other reservation statuses.
        if ($user['role'] !== 'host_staff') {
            json_out([
                'error' => 'You are not allowed to perform this action'
            ], 403);
        }

        // Host edits booking details (date, slot, party size).
        if (isset($data['reservation_date']) || isset($data['slot_id']) || isset($data['party_size'])) {

            if (in_array($reservation['status'], ['cancelled', 'arrived', 'no_show'], true)) {
                json_out(['error' => 'This reservation is already in a final status'], 409);
            }

            $input = validate_reservation_input($data);
            $pdo = db();

            try {
                $pdo->beginTransaction();

                $slotCheck = $pdo->prepare('SELECT id FROM time_slots WHERE id = ?');
                $slotCheck->execute([$input['slot_id']]);

                if (!$slotCheck->fetch()) {
                    $pdo->rollBack();
                    json_out(['error' => 'Selected time slot does not exist'], 422);
                }

                // Ignore this booking's own row so it does not block itself.
                $table = find_smallest_available_table(
                    $pdo,
                    $input['party_size'],
                    $input['slot_id'],
                    $input['reservation_date'],
                    $id
                );

                if (!$table) {
                    $pdo->rollBack();
                    json_out(['error' => 'No suitable table is available for this date and time slot'], 409);
                }

                $stmt = $pdo->prepare(
                    'UPDATE reservations
                     SET table_id = ?, slot_id = ?, party_size = ?, reservation_date = ?
                     WHERE id = ?'
                );
                $stmt->execute([
                    $table['id'],
                    $input['slot_id'],
                    $input['party_size'],
                    $input['reservation_date'],
                    $id
                ]);

                $pdo->commit();

                json_out([
                    'message' => 'Reservation updated',
                    'assigned_table' => $table['table_number']
                ]);

            } catch (Throwable $e) {
                if ($pdo->inTransaction()) {
                    $pdo->rollBack();
                }
                throw $e;
            }
        }

        $status = $data['status'] ?? '';

        $allowed = [
            'pending',
            'confirmed',
            'cancelled',
            'arrived',
            'no_show'
        ];

        if (!in_array($status, $allowed, true)) {
            json_out([
                'error' => 'Invalid reservation status'
            ], 422);
        }

        if (in_array(
            $reservation['status'],
            ['cancelled', 'arrived', 'no_show'],
            true
        )) {
            json_out([
                'error' => 'This reservation is already in a final status'
            ], 409);
        }

        $stmt = db()->prepare(
            'UPDATE reservations SET status = ? WHERE id = ?'
        );

        $stmt->execute([$status, $id]);

        json_out([
            'message' => 'Reservation status updated',
            'status' => $status
        ]);


    // =====================================
    // DELETE: DELETE RESERVATION
    // =====================================

    case 'DELETE':

        require_role('host_staff');

        if ($id < 1) {
            json_out([
                'error' => 'Valid reservation ID is required'
            ], 400);
        }

        $stmt = db()->prepare(
            'DELETE FROM reservations WHERE id = ?'
        );

        $stmt->execute([$id]);

        if ($stmt->rowCount() === 0) {
            json_out([
                'error' => 'Reservation not found'
            ], 404);
        }

        json_out([
            'message' => 'Reservation deleted successfully'
        ]);


    // =====================================
    // OTHER HTTP METHODS
    // =====================================

    default:

        json_out([
            'error' => 'Method not allowed'
        ], 405);
}
