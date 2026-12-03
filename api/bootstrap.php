<?php
declare(strict_types=1);

if (basename($_SERVER['SCRIPT_FILENAME'] ?? '') === 'bootstrap.php') {
    http_response_code(403);
    exit('Forbidden');
}

$APP_CONFIG = require __DIR__ . '/config.php';
date_default_timezone_set($APP_CONFIG['timezone'] ?? 'Asia/Kolkata');

// Baseline API & Web Security Headers
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store, no-cache, must-revalidate, private');
header('Pragma: no-cache');
header('X-Content-Type-Options: nosniff');
header('X-Frame-Options: DENY');
header("Content-Security-Policy: default-src 'none'; frame-ancestors 'none'; base-uri 'none'");
header('Referrer-Policy: strict-origin-when-cross-origin');
header('Permissions-Policy: camera=(), geolocation=(), microphone=(), focus-without-user-activation=()');
header('Cross-Origin-Resource-Policy: same-origin');
header('Vary: Sec-Fetch-Dest, Sec-Fetch-Mode, Sec-Fetch-Site');

if (is_https_request()) {
    header('Strict-Transport-Security: max-age=31536000; includeSubDomains');
}

// Fetch Metadata Resource Isolation (reject cross-site requests before auth/DB)
$secFetchSite = $_SERVER['HTTP_SEC_FETCH_SITE'] ?? '';
if ($secFetchSite !== '' && !in_array($secFetchSite, ['same-origin', 'same-site', 'none'], true)) {
    http_response_code(403);
    echo json_encode(['ok' => false, 'error' => 'Cross-site request blocked by security policy.']);
    exit;
}

if (($_SERVER['REQUEST_METHOD'] ?? 'GET') === 'OPTIONS') {
    http_response_code(204);
    exit;
}

function is_https_request(): bool {
    if (!empty($_SERVER['HTTPS']) && strtolower((string)$_SERVER['HTTPS']) !== 'off') {
        return true;
    }
    if (!empty($_SERVER['HTTP_X_FORWARDED_PROTO']) && strtolower((string)$_SERVER['HTTP_X_FORWARDED_PROTO']) === 'https') {
        return true;
    }
    if (!empty($_SERVER['HTTP_X_FORWARDED_SSL']) && strtolower((string)$_SERVER['HTTP_X_FORWARDED_SSL']) === 'on') {
        return true;
    }
    if (!empty($_SERVER['HTTP_FRONT_END_HTTPS']) && strtolower((string)$_SERVER['HTTP_FRONT_END_HTTPS']) !== 'off') {
        return true;
    }
    if (isset($_SERVER['HTTP_CF_VISITOR']) && str_contains((string)$_SERVER['HTTP_CF_VISITOR'], '"scheme":"https"')) {
        return true;
    }
    return ((int)($_SERVER['SERVER_PORT'] ?? 80)) === 443;
}

function session_cookie_name(): string {
    return is_https_request() ? '__Host-sa_sess' : 'sa_sess';
}

function get_client_ip(): string {
    if (!empty($_SERVER['HTTP_CF_CONNECTING_IP'])) {
        return substr(trim((string)$_SERVER['HTTP_CF_CONNECTING_IP']), 0, 45);
    }
    if (!empty($_SERVER['HTTP_X_FORWARDED_FOR'])) {
        $parts = explode(',', (string)$_SERVER['HTTP_X_FORWARDED_FOR']);
        $first = trim($parts[0]);
        if (filter_var($first, FILTER_VALIDATE_IP)) {
            return substr($first, 0, 45);
        }
    }
    if (!empty($_SERVER['HTTP_CLIENT_IP']) && filter_var($_SERVER['HTTP_CLIENT_IP'], FILTER_VALIDATE_IP)) {
        return substr(trim((string)$_SERVER['HTTP_CLIENT_IP']), 0, 45);
    }
    return substr(trim((string)($_SERVER['REMOTE_ADDR'] ?? '0.0.0.0')), 0, 45);
}

function get_user_agent(): string {
    return substr(trim((string)($_SERVER['HTTP_USER_AGENT'] ?? 'unknown')), 0, 255);
}

function get_pdo(): PDO {
    static $pdo = null;
    global $APP_CONFIG;
    if ($pdo instanceof PDO) {
        return $pdo;
    }

    $dsn = sprintf(
        'mysql:host=%s;port=%s;dbname=%s;charset=utf8mb4',
        $APP_CONFIG['db_host'],
        $APP_CONFIG['db_port'],
        $APP_CONFIG['db_name']
    );

    try {
        $pdo = new PDO($dsn, $APP_CONFIG['db_user'], $APP_CONFIG['db_pass'], [
            PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
            PDO::ATTR_EMULATE_PREPARES => false,
        ]);
        $pdo->exec("SET time_zone = '+05:30'");
        ensure_schema_upgrades($pdo);
    } catch (PDOException $e) {
        error_log('ShareAuto DB connection error: ' . $e->getMessage());
        json_error('Database service unavailable. Please verify MySQL is running.', 500);
    }

    return $pdo;
}

function ensure_schema_upgrades(PDO $pdo): void {
    static $checked = false;
    if ($checked) {
        return;
    }
    $checked = true;
    try {
        $colStmt = $pdo->query("SHOW COLUMNS FROM users LIKE 'avatar_url'");
        if (!$colStmt || !$colStmt->fetch()) {
            $pdo->exec("ALTER TABLE users ADD COLUMN avatar_url MEDIUMTEXT NULL AFTER join_comment");
        }
        $repColStmt = $pdo->query("SHOW COLUMNS FROM users LIKE 'total_reports'");
        if (!$repColStmt || !$repColStmt->fetch()) {
            $pdo->exec("ALTER TABLE users ADD COLUMN total_reports INT UNSIGNED NOT NULL DEFAULT 0 AFTER total_calls_made");
        }
        $pdo->exec("
            ALTER TABLE suspect_flags
            MODIFY COLUMN flag_type ENUM('BOOK_CALL_CANCEL', 'REPEATED_CANCEL', 'EXCESSIVE_CALLS', 'USER_REPORTED', 'ADMIN_MANUAL') NOT NULL DEFAULT 'BOOK_CALL_CANCEL'
        ");
        $pdo->exec("
            CREATE TABLE IF NOT EXISTS user_reports (
                id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
                reporter_user_id INT UNSIGNED NOT NULL,
                reported_user_id INT UNSIGNED NOT NULL,
                ride_id INT UNSIGNED NULL,
                reason VARCHAR(120) NOT NULL,
                details VARCHAR(400) NULL,
                created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
                INDEX idx_reports_reported (reported_user_id, created_at),
                INDEX idx_reports_reporter (reporter_user_id, reported_user_id),
                CONSTRAINT fk_report_reporter FOREIGN KEY (reporter_user_id) REFERENCES users(id) ON DELETE CASCADE,
                CONSTRAINT fk_report_reported FOREIGN KEY (reported_user_id) REFERENCES users(id) ON DELETE CASCADE,
                CONSTRAINT fk_report_ride FOREIGN KEY (ride_id) REFERENCES rides(id) ON DELETE SET NULL
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
        ");
        $pdo->exec("
            CREATE TABLE IF NOT EXISTS ride_templates (
                id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
                community_name VARCHAR(150) NOT NULL,
                title VARCHAR(120) NOT NULL,
                pickup_point VARCHAR(140) NOT NULL,
                drop_point VARCHAR(140) NOT NULL,
                default_note VARCHAR(280) NULL,
                is_active TINYINT(1) NOT NULL DEFAULT 1,
                sort_order INT UNSIGNED NOT NULL DEFAULT 0,
                created_by BIGINT UNSIGNED NULL,
                created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
                INDEX idx_templates_community (community_name, is_active, sort_order)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
        ");
    } catch (Throwable $e) {
        // Ignore non-fatal schema migration checks on concurrent requests
    }
}

function json_response(array $payload, int $status = 200): never {
    http_response_code($status);
    echo json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

function json_error(string $message, int $status = 400, array $extra = []): never {
    json_response(array_merge(['ok' => false, 'error' => $message], $extra), $status);
}

function is_private_or_local_host(string $hostname): bool {
    $h = strtolower(trim($hostname));
    if ($h === 'localhost' || $h === '127.0.0.1' || $h === '::1' || str_ends_with($h, '.local')) {
        return true;
    }
    if (filter_var($h, FILTER_VALIDATE_IP, FILTER_FLAG_IPV4)) {
        // RFC1918 private LAN ranges: 10.0.0.0/8, 172.16.0.0/12, 192.168.0.0/16
        return (bool)preg_match('/^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/', $h);
    }
    return false;
}

function require_method(string $expected): void {
    $actual = strtoupper((string)($_SERVER['REQUEST_METHOD'] ?? 'GET'));
    if ($actual !== strtoupper($expected)) {
        json_error('Method not allowed.', 405);
    }

    // Verify Origin header if present on state-mutating requests
    if (in_array($actual, ['POST', 'PUT', 'PATCH', 'DELETE'], true)) {
        $origin = $_SERVER['HTTP_ORIGIN'] ?? '';
        $host = $_SERVER['HTTP_HOST'] ?? '';
        $forwardedHost = trim(explode(',', (string)($_SERVER['HTTP_X_FORWARDED_HOST'] ?? ''))[0]);

        if ($origin !== '' && $host !== '') {
            $originHost = (string)(parse_url($origin, PHP_URL_HOST) ?? '');
            $originPort = parse_url($origin, PHP_URL_PORT);
            $originHostWithPort = $originPort ? ($originHost . ':' . $originPort) : $originHost;
            $serverHostOnly = (string)(parse_url('http://' . $host, PHP_URL_HOST) ?? $host);
            $forwardedHostOnly = $forwardedHost !== ''
                ? (string)(parse_url('http://' . $forwardedHost, PHP_URL_HOST) ?? $forwardedHost)
                : '';

            $matchesDirectHost =
                strcasecmp($originHostWithPort, $host) === 0 ||
                strcasecmp($originHost, $serverHostOnly) === 0;

            $matchesForwardedHost =
                $forwardedHost !== '' &&
                (strcasecmp($originHostWithPort, $forwardedHost) === 0 ||
                 strcasecmp($originHost, $forwardedHostOnly) === 0);

            // Allow mobile devices on the same Wi-Fi/LAN when connecting to local dev server
            $isLanOrLocalDev =
                is_private_or_local_host($serverHostOnly) &&
                is_private_or_local_host($originHost);

            if (!$matchesDirectHost && !$matchesForwardedHost && !$isLanOrLocalDev) {
                json_error('Invalid request origin.', 403);
            }
        }
    }
}

function read_json_body(): array {
    $raw = file_get_contents('php://input');
    if ($raw === false || trim($raw) === '') {
        return $_POST ?: [];
    }
    if (strlen($raw) > 350000) {
        json_error('Payload too large.', 413);
    }
    $decoded = json_decode($raw, true);
    if (!is_array($decoded)) {
        json_error('Invalid JSON request body.', 400);
    }
    return $decoded;
}

function clean_text(mixed $val, int $maxLen = 150, bool $scrubPhones = false): string {
    if (!is_scalar($val)) {
        return '';
    }
    // Strip control chars cleanly while preserving Unicode names/Devanagari
    $str = preg_replace('/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/u', '', trim((string)$val)) ?? '';
    if ($scrubPhones && $str !== '') {
        // Mask any 10-digit Indian mobile numbers accidentally typed in comments/notes
        $str = preg_replace_callback(
            '/(?<!\d)(?:\+?91[\s\-]?)?([6-9]\d{7})(\d{2})(?!\d)/',
            static fn(array $m): string => '+91 ••••••••' . $m[2],
            $str
        ) ?? $str;
    }
    return mb_substr($str, 0, $maxLen, 'UTF-8');
}

function normalize_indian_phone(string $raw): ?string {
    $digits = preg_replace('/\D+/', '', $raw) ?? '';
    if (strlen($digits) === 12 && str_starts_with($digits, '91')) {
        $digits = substr($digits, 2);
    } elseif (strlen($digits) === 11 && str_starts_with($digits, '0')) {
        $digits = substr($digits, 1);
    }
    if (!preg_match('/^[6-9]\d{9}$/', $digits)) {
        return null;
    }
    return $digits;
}

/**
 * Masks mobile numbers universally so raw numbers are NEVER exposed in any UI or JSON response.
 */
function format_tower_label(string $tower): string {
    $t = trim($tower);
    if ($t === '') return 'Tower -';
    if (preg_match('/^(tower|wing|block|bldg|building)\b/i', $t)) {
        return $t;
    }
    return 'Tower ' . $t;
}

function mask_phone(string $normalizedTenDigits): string {
    $digits = preg_replace('/\D+/', '', $normalizedTenDigits) ?? '';
    if (strlen($digits) < 2) {
        return '+91 ••••••••••';
    }
    $lastTwo = substr($digits, -2);
    return '+91 ••••••••' . $lastTwo;
}

function format_e164_dial(string $normalizedTenDigits): string {
    $digits = preg_replace('/\D+/', '', $normalizedTenDigits) ?? '';
    return '+91' . $digits;
}

function set_session_cookie(string $rawToken, int $ttlSeconds): void {
    $isHttps = is_https_request();
    // 1. Standard cross-browser session cookie (compatible with all mobile and desktop browsers)
    setcookie('sa_sess', $rawToken, [
        'expires' => time() + $ttlSeconds,
        'path' => '/',
        'secure' => $isHttps,
        'httponly' => true,
        'samesite' => 'Lax',
    ]);
    // 2. Strict host-bound cookie for modern browsers over secure HTTPS
    if ($isHttps) {
        setcookie('__Host-sa_sess', $rawToken, [
            'expires' => time() + $ttlSeconds,
            'path' => '/',
            'secure' => true,
            'httponly' => true,
            'samesite' => 'Lax',
        ]);
    }
}

function clear_session_cookies(): void {
    foreach (['__Host-sa_sess', 'sa_sess'] as $name) {
        setcookie($name, '', [
            'expires' => time() - 3600,
            'path' => '/',
            'secure' => is_https_request() || str_starts_with($name, '__Host-'),
            'httponly' => true,
            'samesite' => 'Lax',
        ]);
    }
}

function get_current_session(PDO $pdo): ?array {
    $rawToken = $_COOKIE['__Host-sa_sess'] ?? $_COOKIE['sa_sess'] ?? '';
    if (!is_string($rawToken) || strlen($rawToken) < 32) {
        return null;
    }
    $tokenHash = hash('sha256', $rawToken);

    $stmt = $pdo->prepare("
        SELECT
            s.id AS session_id,
            s.csrf_token,
            s.expires_at,
            u.id,
            u.role,
            u.username,
            u.full_name,
            u.phone_masked,
            u.community_name,
            u.tower,
            u.floor_number,
            u.flat_number,
            u.join_comment,
            u.avatar_url,
            u.status,
            u.approved_by,
            u.approved_at,
            u.is_suspect,
            u.suspect_score,
            u.suspect_reason,
            u.total_bookings,
            u.total_cancellations,
            u.total_calls_made,
            u.total_reports,
            u.created_at
        FROM user_sessions s
        INNER JOIN users u ON u.id = s.user_id
        WHERE s.session_token_hash = :hash
          AND s.expires_at > NOW()
        LIMIT 1
    ");
    $stmt->execute([':hash' => $tokenHash]);
    $row = $stmt->fetch();

    if (!$row) {
        return null;
    }

    // Immediately block removed or rejected accounts and destroy their session
    if (in_array($row['status'], ['removed', 'rejected'], true)) {
        $del = $pdo->prepare('DELETE FROM user_sessions WHERE id = :id');
        $del->execute([':id' => $row['session_id']]);
        clear_session_cookies();
        return null;
    }

    // Touch last_seen_at occasionally
    $upd = $pdo->prepare('UPDATE user_sessions SET last_seen_at = NOW() WHERE id = :id');
    $upd->execute([':id' => $row['session_id']]);

    return $row;
}

function require_auth(PDO $pdo, bool $requireCsrfOnMutate = true): array {
    $session = get_current_session($pdo);
    if (!$session) {
        json_error('Authentication required. Please sign in.', 401);
    }

    $method = strtoupper((string)($_SERVER['REQUEST_METHOD'] ?? 'GET'));
    if ($requireCsrfOnMutate && in_array($method, ['POST', 'PUT', 'PATCH', 'DELETE'], true)) {
        $headerToken = (string)($_SERVER['HTTP_X_CSRF_TOKEN'] ?? '');
        if ($headerToken === '' || !hash_equals((string)$session['csrf_token'], $headerToken)) {
            json_error('Security token mismatch. Please refresh the page and try again.', 403);
        }
    }

    return $session;
}

function require_approved_user(PDO $pdo): array {
    $session = require_auth($pdo, true);
    if ($session['role'] !== 'admin' && $session['status'] !== 'approved') {
        json_error('Your community membership is awaiting verification.', 403, ['account_status' => $session['status']]);
    }
    return $session;
}

function require_admin(PDO $pdo): array {
    $session = require_auth($pdo, true);
    if ($session['role'] !== 'admin') {
        json_error('Admin privileges required.', 403);
    }
    return $session;
}

function serialize_public_user(array $u): array {
    return [
        'id' => (int)$u['id'],
        'role' => (string)$u['role'],
        'username' => $u['username'] ?? null,
        'full_name' => (string)$u['full_name'],
        'phone_masked' => (string)$u['phone_masked'],
        'community_name' => (string)$u['community_name'],
        'tower' => (string)$u['tower'],
        'floor_number' => (string)$u['floor_number'],
        'flat_number' => (string)$u['flat_number'],
        'join_comment' => $u['join_comment'] ?? null,
        'avatar_url' => $u['avatar_url'] ?? null,
        'status' => (string)$u['status'],
        'created_at' => (string)$u['created_at'],
    ];
}

function enforce_rate_limit(
    PDO $pdo,
    string $scope,
    string $subject,
    int $maxAttempts,
    int $windowSeconds,
    int $blockSeconds
): void {
    $key = substr($scope . ':' . hash('sha256', $subject), 0, 128);

    $stmt = $pdo->prepare('SELECT attempts, window_started_at, blocked_until FROM rate_limits WHERE rate_key = :k LIMIT 1');
    $stmt->execute([':k' => $key]);
    $row = $stmt->fetch();

    $now = new DateTimeImmutable('now');

    if ($row) {
        if (!empty($row['blocked_until'])) {
            $blockedUntil = new DateTimeImmutable((string)$row['blocked_until']);
            if ($blockedUntil > $now) {
                $retrySecs = max(1, $blockedUntil->getTimestamp() - $now->getTimestamp());
                header('Retry-After: ' . $retrySecs);
                json_error("Too many attempts. Please wait {$retrySecs} seconds and try again.", 429);
            }
        }

        $windowStart = new DateTimeImmutable((string)$row['window_started_at']);
        if (($now->getTimestamp() - $windowStart->getTimestamp()) > $windowSeconds) {
            $upd = $pdo->prepare('UPDATE rate_limits SET attempts = 1, window_started_at = NOW(), blocked_until = NULL WHERE rate_key = :k');
            $upd->execute([':k' => $key]);
            return;
        }

        $nextAttempts = ((int)$row['attempts']) + 1;
        if ($nextAttempts > $maxAttempts) {
            $blockUntilStr = $now->modify("+{$blockSeconds} seconds")->format('Y-m-d H:i:s');
            $upd = $pdo->prepare('UPDATE rate_limits SET attempts = :a, blocked_until = :b WHERE rate_key = :k');
            $upd->execute([':a' => $nextAttempts, ':b' => $blockUntilStr, ':k' => $key]);
            header('Retry-After: ' . $blockSeconds);
            json_error("Rate limit exceeded for safety. Please wait {$blockSeconds} seconds.", 429);
        }

        $upd = $pdo->prepare('UPDATE rate_limits SET attempts = :a WHERE rate_key = :k');
        $upd->execute([':a' => $nextAttempts, ':k' => $key]);
        return;
    }

    $ins = $pdo->prepare('INSERT INTO rate_limits (rate_key, attempts, window_started_at, blocked_until) VALUES (:k, 1, NOW(), NULL)');
    $ins->execute([':k' => $key]);
}

function clear_rate_limit(PDO $pdo, string $scope, string $subject): void {
    $key = substr($scope . ':' . hash('sha256', $subject), 0, 128);
    $stmt = $pdo->prepare('DELETE FROM rate_limits WHERE rate_key = :k');
    $stmt->execute([':k' => $key]);
}

function log_activity(
    PDO $pdo,
    ?int $actorUserId,
    string $actionType,
    string $description,
    ?int $targetUserId = null,
    ?int $rideId = null,
    ?array $metadata = null
): void {
    $stmt = $pdo->prepare('
        INSERT INTO activity_logs (actor_user_id, target_user_id, ride_id, action_type, description, metadata_json, ip_address, user_agent)
        VALUES (:actor, :target, :ride, :action, :desc, :meta, :ip, :ua)
    ');
    $stmt->execute([
        ':actor' => $actorUserId,
        ':target' => $targetUserId,
        ':ride' => $rideId,
        ':action' => substr($actionType, 0, 60),
        ':desc' => mb_substr($description, 0, 500, 'UTF-8'),
        ':meta' => $metadata ? json_encode($metadata, JSON_UNESCAPED_UNICODE) : null,
        ':ip' => get_client_ip(),
        ':ua' => get_user_agent(),
    ]);
}

