
-- =============================================
-- MESALUMINA: RESTAURANT TABLE RESERVATION
-- Database: mesalumina_db
-- IT304 Activity #5
-- =============================================

-- Remove existing tables in foreign-key order.
-- This allows the file to be imported again.

DROP TABLE IF EXISTS reservations;
DROP TABLE IF EXISTS time_slots;
DROP TABLE IF EXISTS restaurant_tables;
DROP TABLE IF EXISTS users;


-- =============================================
-- 1. USERS TABLE
-- Host Staff and Diner accounts
-- =============================================

CREATE TABLE users (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    email VARCHAR(100) NOT NULL UNIQUE,
    password VARCHAR(255) NOT NULL,
    role ENUM('host_staff', 'diner') NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;


-- =============================================
-- 2. RESTAURANT TABLES
-- Physical restaurant tables
-- =============================================

CREATE TABLE restaurant_tables (
    id INT AUTO_INCREMENT PRIMARY KEY,
    table_number VARCHAR(20) NOT NULL UNIQUE,
    seat_count INT NOT NULL,
    status ENUM('available', 'maintenance')
        NOT NULL DEFAULT 'available',

    CHECK (seat_count > 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;


-- =============================================
-- 3. TIME SLOTS
-- Reservation schedules
-- =============================================

CREATE TABLE time_slots (
    id INT AUTO_INCREMENT PRIMARY KEY,
    slot_name VARCHAR(50) NOT NULL,
    start_time TIME NOT NULL,
    end_time TIME NOT NULL,

    CHECK (end_time > start_time)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;


-- =============================================
-- 4. RESERVATIONS
-- Customer table reservations
-- =============================================

CREATE TABLE reservations (
    id INT AUTO_INCREMENT PRIMARY KEY,
    diner_id INT NOT NULL,
    table_id INT NOT NULL,
    slot_id INT NOT NULL,
    party_size INT NOT NULL,
    reservation_date DATE NOT NULL,

    status ENUM(
        'pending',
        'confirmed',
        'cancelled',
        'arrived',
        'no_show'
    ) NOT NULL DEFAULT 'pending',

    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

    FOREIGN KEY (diner_id)
        REFERENCES users(id)
        ON DELETE RESTRICT,

    FOREIGN KEY (table_id)
        REFERENCES restaurant_tables(id)
        ON DELETE RESTRICT,

    FOREIGN KEY (slot_id)
        REFERENCES time_slots(id)
        ON DELETE RESTRICT,

    CHECK (party_size > 0),

    INDEX idx_reservation_search
        (reservation_date, slot_id, status),

    INDEX idx_reservation_table
        (table_id, reservation_date, slot_id, status)

) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;


-- =============================================
-- SAMPLE DATA
-- =============================================

-- USERS
-- Host password: MesaHost@123
-- Diner password: Diner@123
-- Passwords are PHP password_hash() values.

INSERT INTO users (name, email, password, role) VALUES

(
    'MesaLumina Admin',
    'admin@mesalumina.com',
    '$2y$12$f3lLHyJhjQutb1vsxcCcTuAYuuCmba4WMSSuiv5AV8nAFuSKjvxxW',
    'host_staff'
),

(
    'Juan Dela Cruz',
    'juan@gmail.com',
    '$2y$12$gIFNyNE5v6DZE20rGVpRs.C8QwaY3OxrloNk0cCYPtnVXMwNrURRG',
    'diner'
),

(
    'Maria Santos',
    'maria@gmail.com',
    '$2y$12$gIFNyNE5v6DZE20rGVpRs.C8QwaY3OxrloNk0cCYPtnVXMwNrURRG',
    'diner'
);


-- RESTAURANT TABLES

INSERT INTO restaurant_tables
(table_number, seat_count, status) VALUES

('T01', 2, 'available'),
('T02', 4, 'available'),
('T03', 6, 'available'),
('T04', 8, 'available'),
('T05', 4, 'maintenance');


-- TIME SLOTS

INSERT INTO time_slots
(slot_name, start_time, end_time) VALUES

('Breakfast', '06:00:00', '07:00:00'),
('Lunch', '11:00:00', '12:00:00'),
('Dinner', '18:00:00', '19:00:00');


-- =============================================
-- SAMPLE RESERVATIONS
-- =============================================

-- Dates are relative to the day the file is imported, so the test
-- scenarios stay in the future (the API rejects past dates).

-- TEST SCENARIO 1: FULLY BOOKED SLOT
-- Tomorrow - Lunch (slot 2)
-- Every available table is already reserved (T05 is in maintenance).
-- Any diner booking for tomorrow's Lunch should be refused.

INSERT INTO reservations
(diner_id, table_id, slot_id, party_size,
 reservation_date, status) VALUES

(2, 1, 2, 2, CURDATE() + INTERVAL 1 DAY, 'confirmed'),
(2, 2, 2, 4, CURDATE() + INTERVAL 1 DAY, 'confirmed'),
(3, 3, 2, 6, CURDATE() + INTERVAL 1 DAY, 'confirmed'),
(3, 4, 2, 8, CURDATE() + INTERVAL 1 DAY, 'confirmed');


-- TEST SCENARIO 2: AVAILABLE SLOT
-- The day after tomorrow - Lunch
-- All available tables are free.
-- A diner booking for 3 guests should receive T02,
-- because it is the smallest table that fits 3 guests.
-- A party of 9 should be refused (no table has 9 seats).


-- =============================================
-- END OF MESALUMINA DATABASE
-- =============================================
