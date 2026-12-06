
<?php

require_once __DIR__ . '/db.php';

// Validate reservation information.
function validate_reservation_input(array $data): array {

    $partySize = filter_var(
        $data['party_size'] ?? null,
        FILTER_VALIDATE_INT
    );

    $slotId = filter_var(
        $data['slot_id'] ?? null,
        FILTER_VALIDATE_INT
    );

    $date = trim((string)($data['reservation_date'] ?? ''));

    if (!$partySize || $partySize < 1) {
        json_out(['error' => 'Party size must be at least 1'], 422);
    }

    if (!$slotId || $slotId < 1) {
        json_out(['error' => 'A valid time slot is required'], 422);
    }

    $dateObject = DateTimeImmutable::createFromFormat('!Y-m-d', $date);

    if (!$dateObject || $dateObject->format('Y-m-d') !== $date) {
        json_out(['error' => 'Invalid reservation date. Use YYYY-MM-DD'], 422);
    }

    if ($dateObject < new DateTimeImmutable('today')) {
        json_out(['error' => 'Reservation date cannot be in the past'], 422);
    }

    return [
        'party_size' => $partySize,
        'slot_id' => $slotId,
        'reservation_date' => $date
    ];
}

// Find the smallest available table for a reservation.
function find_smallest_available_table(
    PDO $pdo,
    int $partySize,
    int $slotId,
    string $reservationDate,
    int $excludeReservationId = 0
): ?array {

    $sql = "
        SELECT t.id, t.table_number, t.seat_count
        FROM restaurant_tables t
        WHERE t.status = 'available'
          AND t.seat_count >= ?
          AND NOT EXISTS (
              SELECT 1
              FROM reservations r
              WHERE r.table_id = t.id
                AND r.slot_id = ?
                AND r.reservation_date = ?
                AND r.status IN ('pending', 'confirmed', 'arrived')
                AND r.id <> ?
          )
        ORDER BY t.seat_count ASC, t.id ASC
        LIMIT 1
        FOR UPDATE
    ";

    $stmt = $pdo->prepare($sql);

    $stmt->execute([
        $partySize,
        $slotId,
        $reservationDate,
        $excludeReservationId
    ]);

    $table = $stmt->fetch();

    return $table ?: null;
}

// Prevent one diner from having duplicate active reservations
// for the same date and time slot.
function check_duplicate_diner_reservation(
    PDO $pdo,
    int $dinerId,
    string $reservationDate,
    int $slotId,
    int $excludeReservationId = 0
): bool {

    $stmt = $pdo->prepare("
        SELECT id
        FROM reservations
        WHERE diner_id = ?
          AND reservation_date = ?
          AND slot_id = ?
          AND status IN ('pending', 'confirmed', 'arrived')
          AND id <> ?
        LIMIT 1
        FOR UPDATE
    ");

    $stmt->execute([
        $dinerId,
        $reservationDate,
        $slotId,
        $excludeReservationId
    ]);

    return (bool) $stmt->fetch();
}
