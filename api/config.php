<?php
declare(strict_types=1);

// Prevent direct HTTP execution
if (basename($_SERVER['SCRIPT_FILENAME'] ?? '') === 'config.php') {
    http_response_code(403);
    exit('Forbidden');
}

$defaultConfig = [
    'db_host' => getenv('DB_HOST') ?: '127.0.0.1',
    'db_port' => getenv('DB_PORT') ?: '3306',
    'db_name' => getenv('DB_NAME') ?: 'share_auto',
    'db_user' => getenv('DB_USER') ?: 'root',
    'db_pass' => getenv('DB_PASS') !== false ? getenv('DB_PASS') : '',
    'timezone' => 'Asia/Kolkata',
    'session_ttl_seconds' => 86400 * 7, // 7 days
    'default_community' => 'Sahyadri Greens Co-op Housing Society',
];

$prodConfigFile = __DIR__ . '/config.production.php';
if (is_file($prodConfigFile)) {
    $overrides = require $prodConfigFile;
    if (is_array($overrides)) {
        $defaultConfig = array_merge($defaultConfig, $overrides);
    }
}

return $defaultConfig;

