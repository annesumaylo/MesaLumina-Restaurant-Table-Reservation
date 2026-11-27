
<?php

// Reuse the existing database connection and JSON functions.
require_once __DIR__ . '/db.php';

// Get the database connection.
function get_db(): PDO {
    return db();
}
