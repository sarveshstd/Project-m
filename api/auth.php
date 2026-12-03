<?php
declare(strict_types=1);

require_once __DIR__ . '/bootstrap.php';

$pdo = get_pdo();
$action = (string)($_GET['action'] ?? 'me');

// Dummy hash for constant-time comparison when user does not exist (prevents phone enumeration)
const DUMMY_PASSWORD_HASH = '$2y$12$R9h/cIPz0gi.URNNX3kh2OPST9/PgBkqquzi.Ss7KIUgO2t0jWMUW';

if ($action === 'me') {
    require_method('GET');
    $session = get_current_session($pdo);
    if (!$session) {
        json_response([
            'ok' => true,
            'authenticated' => false,
            'user' => null,
            'csrf_token' => null,
            'server_date' => date('Y-m-d'),
            'server_time' => date('H:i'),
        ]);
    }

    // Count pending approvals visible to this user for nav badge
    $pendingCount = 0;
    if ($session['role'] === 'admin') {
        $st = $pdo->query("SELECT COUNT(*) FROM users WHERE status = 'pending'");
        $pendingCount = (int)$st->fetchColumn();
    } elseif ($session['status'] === 'approved') {
        $st = $pdo->prepare("SELECT COUNT(*) FROM users WHERE status = 'pending' AND community_name = :c");
        $st->execute([':c' => $session['community_name']]);
        $pendingCount = (int)$st->fetchColumn();
    }

    $suspectCount = 0;
    if ($session['role'] === 'admin') {
        $st = $pdo->query("SELECT COUNT(*) FROM users WHERE is_suspect = 1 AND status != 'removed'");
        $suspectCount = (int)$st->fetchColumn();
    }

    json_response([
        'ok' => true,
        'authenticated' => true,
        'user' => serialize_public_user($session),
        'csrf_token' => (string)$session['csrf_token'],
        'pending_approvals_count' => $pendingCount,
        'suspect_users_count' => $suspectCount,
        'server_date' => date('Y-m-d'),
        'server_time' => date('H:i'),
    ]);
}

if ($action === 'login') {
    require_method('POST');
    $body = read_json_body();
    $identifier = clean_text($body['identifier'] ?? '', 80);
    $password = (string)($body['password'] ?? '');
    $portal = clean_text($body['portal'] ?? 'any', 20);

    if ($identifier === '' || $password === '') {
        json_error('Please enter your login ID / mobile number and password.', 400);
    }

    $ip = get_client_ip();
    enforce_rate_limit($pdo, 'login_ip', $ip, 15, 900, 300);
    enforce_rate_limit($pdo, 'login_id', strtolower($identifier), 8, 900, 300);

    $phoneNorm = normalize_indian_phone($identifier);
    if ($phoneNorm !== null) {
        $stmt = $pdo->prepare('SELECT * FROM users WHERE phone_normalized = :p LIMIT 1');
        $stmt->execute([':p' => $phoneNorm]);
    } else {
        $stmt = $pdo->prepare('SELECT * FROM users WHERE username = :u LIMIT 1');
        $stmt->execute([':u' => strtolower($identifier)]);
    }
    $user = $stmt->fetch();

    $hashToCheck = $user ? (string)$user['password_hash'] : DUMMY_PASSWORD_HASH;
    $validPassword = password_verify($password, $hashToCheck);

    if (!$user || !$validPassword) {
        log_activity(
            $pdo,
            $user ? (int)$user['id'] : null,
            'LOGIN_FAILED',
            'Failed sign-in attempt for masked identifier.'
        );
        json_error('Invalid credentials. Please check your mobile/username and password.', 401);
    }

    if ($user['status'] === 'removed') {
        log_activity($pdo, (int)$user['id'], 'LOGIN_BLOCKED', 'Removed user attempted sign-in.');
        json_error('Your account has been removed by the Community Admin for safety policy violations.', 403);
    }

    if ($user['status'] === 'rejected') {
        json_error('Your community membership request was declined. Please contact your Society Admin.', 403);
    }

    if ($portal === 'admin' && $user['role'] !== 'admin') {
        log_activity($pdo, (int)$user['id'], 'ADMIN_ACCESS_DENIED', 'Non-admin attempted Admin Portal sign-in.');
        json_error('This login is strictly for the Community Admin account.', 403);
    }

    clear_rate_limit($pdo, 'login_id', strtolower($identifier));

    // Prune expired sessions occasionally
    $pdo->exec('DELETE FROM user_sessions WHERE expires_at <= NOW()');

    $rawSessionToken = bin2hex(random_bytes(32));
    $sessionHash = hash('sha256', $rawSessionToken);
    $csrfToken = bin2hex(random_bytes(32));
    global $APP_CONFIG;
    $ttl = (int)($APP_CONFIG['session_ttl_seconds'] ?? 604800);
    $expiresAt = (new DateTimeImmutable('now'))->modify("+{$ttl} seconds")->format('Y-m-d H:i:s');

    $ins = $pdo->prepare('
        INSERT INTO user_sessions (user_id, session_token_hash, csrf_token, ip_address, user_agent, expires_at)
        VALUES (:uid, :hash, :csrf, :ip, :ua, :exp)
    ');
    $ins->execute([
        ':uid' => (int)$user['id'],
        ':hash' => $sessionHash,
        ':csrf' => $csrfToken,
        ':ip' => $ip,
        ':ua' => get_user_agent(),
        ':exp' => $expiresAt,
    ]);

    set_session_cookie($rawSessionToken, $ttl);
    log_activity($pdo, (int)$user['id'], 'LOGIN_SUCCESS', sprintf('%s signed in (%s).', $user['full_name'], $user['role']));

    json_response([
        'ok' => true,
        'user' => serialize_public_user($user),
        'csrf_token' => $csrfToken,
        'server_date' => date('Y-m-d'),
        'server_time' => date('H:i'),
    ]);
}

if ($action === 'register') {
    require_method('POST');
    $body = read_json_body();

    // Anti-bot honeypot check
    if (!empty($body['website'])) {
        json_error('Registration rejected.', 400);
    }

    $ip = get_client_ip();
    enforce_rate_limit($pdo, 'register_ip', $ip, 10, 900, 600);

    $inviteToken = clean_text($body['invite_token'] ?? '', 80);
    $fullName = clean_text($body['full_name'] ?? '', 120);
    $rawPhone = clean_text($body['phone'] ?? '', 25);
    $password = (string)($body['password'] ?? '');
    $communityInput = clean_text($body['community_name'] ?? '', 150);
    $tower = clean_text($body['tower'] ?? '', 60);
    $floorNumber = clean_text($body['floor_number'] ?? '', 30);
    $flatNumber = clean_text($body['flat_number'] ?? '', 40);
    $joinComment = clean_text($body['join_comment'] ?? '', 500, true);

    if ($inviteToken === '') {
        json_error('A valid community invite link is required to join.', 400);
    }
    if (mb_strlen($fullName, 'UTF-8') < 2) {
        json_error('Please enter your full name (at least 2 characters).', 400);
    }
    $phoneNorm = normalize_indian_phone($rawPhone);
    if ($phoneNorm === null) {
        json_error('Please enter a valid 10-digit Indian mobile number.', 400);
    }
    if (strlen($password) < 8 || strlen($password) > 128) {
        json_error('Password must be between 8 and 128 characters.', 400);
    }
    if ($tower === '' || $floorNumber === '' || $flatNumber === '') {
        json_error('Tower, Floor, and Flat Number are mandatory for gated community verification.', 400);
    }

    try {
        $pdo->beginTransaction();

        $invStmt = $pdo->prepare('
            SELECT * FROM invites
            WHERE invite_token = :token
              AND is_active = 1
              AND (expires_at IS NULL OR expires_at > NOW())
            FOR UPDATE
        ');
        $invStmt->execute([':token' => $inviteToken]);
        $invite = $invStmt->fetch();

        if (!$invite) {
            $pdo->rollBack();
            json_error('This invite link is invalid, expired, or has been revoked by the Admin.', 400);
        }

        if ($invite['max_uses'] !== null && (int)$invite['uses_count'] >= (int)$invite['max_uses']) {
            $pdo->rollBack();
            json_error('This invite link has reached its maximum allowed sign-ups.', 400);
        }

        // Determine community name: if invite locks community, use it; otherwise use user input if provided
        $finalCommunity = trim((string)$invite['community_name']) !== ''
            ? (string)$invite['community_name']
            : $communityInput;

        if (mb_strlen($finalCommunity, 'UTF-8') < 3) {
            $pdo->rollBack();
            json_error('Community name is required.', 400);
        }

        // Check duplicate or previously banned phone
        $dupStmt = $pdo->prepare('SELECT id, status FROM users WHERE phone_normalized = :p LIMIT 1 FOR UPDATE');
        $dupStmt->execute([':p' => $phoneNorm]);
        $existing = $dupStmt->fetch();
        if ($existing) {
            $pdo->rollBack();
            if ($existing['status'] === 'removed') {
                json_error('This mobile number is blocked from joining the community. Contact the Admin.', 403);
            }
            json_error('An account with this mobile number already exists. Please sign in instead.', 409);
        }

        $masked = mask_phone($phoneNorm);
        $pwdHash = password_hash($password, PASSWORD_BCRYPT, ['cost' => 12]);

        $userIns = $pdo->prepare("
            INSERT INTO users (
                role, username, full_name, phone_normalized, phone_masked, password_hash,
                community_name, tower, floor_number, flat_number, join_comment, invite_id, status
            ) VALUES (
                'resident', NULL, :name, :pnorm, :pmask, :phash,
                :comm, :tower, :floor, :flat, :comment, :invid, 'pending'
            )
        ");
        $userIns->execute([
            ':name' => $fullName,
            ':pnorm' => $phoneNorm,
            ':pmask' => $masked,
            ':phash' => $pwdHash,
            ':comm' => $finalCommunity,
            ':tower' => $tower,
            ':floor' => $floorNumber,
            ':flat' => $flatNumber,
            ':comment' => $joinComment !== '' ? $joinComment : null,
            ':invid' => (int)$invite['id'],
        ]);
        $newUserId = (int)$pdo->lastInsertId();

        $updInv = $pdo->prepare('UPDATE invites SET uses_count = uses_count + 1 WHERE id = :id');
        $updInv->execute([':id' => (int)$invite['id']]);

        // Auto sign-in so user can view their Pending Verification card immediately
        $rawSessionToken = bin2hex(random_bytes(32));
        $sessionHash = hash('sha256', $rawSessionToken);
        $csrfToken = bin2hex(random_bytes(32));
        global $APP_CONFIG;
        $ttl = (int)($APP_CONFIG['session_ttl_seconds'] ?? 604800);
        $expiresAt = (new DateTimeImmutable('now'))->modify("+{$ttl} seconds")->format('Y-m-d H:i:s');

        $sessIns = $pdo->prepare('
            INSERT INTO user_sessions (user_id, session_token_hash, csrf_token, ip_address, user_agent, expires_at)
            VALUES (:uid, :hash, :csrf, :ip, :ua, :exp)
        ');
        $sessIns->execute([
            ':uid' => $newUserId,
            ':hash' => $sessionHash,
            ':csrf' => $csrfToken,
            ':ip' => $ip,
            ':ua' => get_user_agent(),
            ':exp' => $expiresAt,
        ]);

        log_activity(
            $pdo,
            $newUserId,
            'USER_REGISTERED',
            sprintf('New join request from %s (%s, Tower %s, Floor %s, Flat %s).', $fullName, $finalCommunity, $tower, $floorNumber, $flatNumber),
            $newUserId,
            null,
            ['community' => $finalCommunity, 'tower' => $tower, 'floor' => $floorNumber, 'flat' => $flatNumber]
        );

        $userFetch = $pdo->prepare('SELECT * FROM users WHERE id = :id');
        $userFetch->execute([':id' => $newUserId]);
        $createdUser = $userFetch->fetch();

        $pdo->commit();

        set_session_cookie($rawSessionToken, $ttl);

        json_response([
            'ok' => true,
            'message' => 'Registration submitted! Waiting for approval from Admin or a neighbour who knows you.',
            'user' => serialize_public_user($createdUser),
            'csrf_token' => $csrfToken,
        ], 201);
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        error_log('Register error: ' . $e->getMessage());
        json_error('Could not complete registration. Please try again.', 500);
    }
}

if ($action === 'change_password') {
    require_method('POST');
    $actor = require_auth($pdo, true);
    $body = read_json_body();

    $currentPwd = (string)($body['current_password'] ?? '');
    $newPwd = (string)($body['new_password'] ?? '');

    if ($currentPwd === '' || strlen($newPwd) < 8 || strlen($newPwd) > 128) {
        json_error('New password must be between 8 and 128 characters.', 400);
    }

    enforce_rate_limit($pdo, 'chg_pwd', (string)$actor['id'], 6, 900, 300);

    $stmt = $pdo->prepare('SELECT password_hash FROM users WHERE id = :id LIMIT 1');
    $stmt->execute([':id' => (int)$actor['id']]);
    $row = $stmt->fetch();

    if (!$row || !password_verify($currentPwd, (string)$row['password_hash'])) {
        log_activity($pdo, (int)$actor['id'], 'PASSWORD_CHANGE_FAILED', 'Incorrect current password during password update.');
        json_error('Current password is incorrect.', 401);
    }

    $newHash = password_hash($newPwd, PASSWORD_BCRYPT, ['cost' => 12]);
    $pdo->prepare('UPDATE users SET password_hash = :h WHERE id = :id')->execute([
        ':h' => $newHash,
        ':id' => (int)$actor['id'],
    ]);

    // Revoke all other sessions for security while keeping current session active
    $pdo->prepare('DELETE FROM user_sessions WHERE user_id = :uid AND id != :sid')->execute([
        ':uid' => (int)$actor['id'],
        ':sid' => (int)$actor['session_id'],
    ]);

    log_activity($pdo, (int)$actor['id'], 'PASSWORD_CHANGED', sprintf('%s updated their account password.', $actor['full_name']));
    json_response(['ok' => true, 'message' => 'Password updated successfully. Other active sessions were signed out.']);
}

if ($action === 'update_profile') {
    require_method('POST');
    $actor = require_auth($pdo, true);
    $body = read_json_body();

    enforce_rate_limit($pdo, 'upd_prof', (string)$actor['id'], 20, 900, 300);

    $fullName = isset($body['full_name']) ? clean_text($body['full_name'], 120) : (string)$actor['full_name'];
    $tower = isset($body['tower']) ? clean_text($body['tower'], 60) : (string)$actor['tower'];
    $floorNumber = isset($body['floor_number']) ? clean_text($body['floor_number'], 30) : (string)$actor['floor_number'];
    $flatNumber = isset($body['flat_number']) ? clean_text($body['flat_number'], 40) : (string)$actor['flat_number'];
    $joinComment = array_key_exists('join_comment', $body)
        ? clean_text($body['join_comment'] ?? '', 500, true)
        : (string)($actor['join_comment'] ?? '');

    if (mb_strlen($fullName, 'UTF-8') < 2) {
        json_error('Please enter your full name (at least 2 characters).', 400);
    }
    if ($tower === '' || $floorNumber === '' || $flatNumber === '') {
        json_error('Tower, Floor, and Flat Number are mandatory.', 400);
    }

    $avatarUrl = $actor['avatar_url'] ?? null;
    if (array_key_exists('avatar_url', $body)) {
        $rawAvatar = trim((string)($body['avatar_url'] ?? ''));
        if ($rawAvatar === '') {
            $avatarUrl = null;
        } else {
            if (strlen($rawAvatar) > 260000) {
                json_error('Profile image is too large. Please choose a smaller photo.', 400);
            }
            if (!preg_match('/^data:image\/(jpeg|jpg|png|webp|svg\+xml);base64,[A-Za-z0-9+\/=]+$/', $rawAvatar)) {
                json_error('Invalid profile picture format. Please upload a JPG, PNG, or WebP image.', 400);
            }
            $avatarUrl = $rawAvatar;
        }
    }

    $upd = $pdo->prepare('
        UPDATE users
        SET full_name = :name,
            tower = :tower,
            floor_number = :floor,
            flat_number = :flat,
            join_comment = :comment,
            avatar_url = :avatar
        WHERE id = :id
    ');
    $upd->execute([
        ':name' => $fullName,
        ':tower' => $tower,
        ':floor' => $floorNumber,
        ':flat' => $flatNumber,
        ':comment' => $joinComment !== '' ? $joinComment : null,
        ':avatar' => $avatarUrl,
        ':id' => (int)$actor['id'],
    ]);

    log_activity(
        $pdo,
        (int)$actor['id'],
        'PROFILE_UPDATED',
        sprintf('%s updated their profile (%s, Flat %s).', $fullName, format_tower_label($tower), $flatNumber)
    );

    $uStmt = $pdo->prepare('SELECT * FROM users WHERE id = :id LIMIT 1');
    $uStmt->execute([':id' => (int)$actor['id']]);
    $updatedUser = $uStmt->fetch();

    json_response([
        'ok' => true,
        'message' => 'Profile updated successfully.',
        'user' => serialize_public_user($updatedUser ?: $actor),
    ]);
}

if ($action === 'logout') {
    require_method('POST');
    $session = get_current_session($pdo);
    if ($session) {
        $headerToken = (string)($_SERVER['HTTP_X_CSRF_TOKEN'] ?? '');
        if ($headerToken !== '' && hash_equals((string)$session['csrf_token'], $headerToken)) {
            $del = $pdo->prepare('DELETE FROM user_sessions WHERE id = :id');
            $del->execute([':id' => (int)$session['session_id']]);
            log_activity($pdo, (int)$session['id'], 'LOGOUT', sprintf('%s signed out.', $session['full_name']));
        }
    }
    clear_session_cookies();
    header('Clear-Site-Data: "cookies", "storage"');
    json_response(['ok' => true]);
}

json_error('Unknown auth action.', 404);

