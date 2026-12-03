<?php
declare(strict_types=1);

/**
 * GoDaddy Shared Hosting Production Config Template
 * Rename this file to `config.production.php` inside `/api/` on your GoDaddy subdomain
 * and fill in your cPanel MySQL Database credentials.
 */
return [
    'db_host' => 'localhost',
    'db_port' => '3306',
    'db_name' => 'cpaneluser_share_auto',
    'db_user' => 'cpaneluser_autoadmin',
    'db_pass' => 'REPLACE_WITH_STRONG_MYSQL_PASSWORD',
    'timezone' => 'Asia/Kolkata',
    'default_community' => 'Sahyadri Greens Co-op Housing Society',
];

