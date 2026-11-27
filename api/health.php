<?php

header('Content-Type: application/json');

echo json_encode([
    'api' => 'login',
    'status' => 'working'
]);

exit;