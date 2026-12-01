
<?php

require_once __DIR__ . '/_auth.php';

require_login();

json_out([
    'user' => current_user()
]);
