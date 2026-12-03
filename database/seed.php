<?php
declare(strict_types=1);

$config = require __DIR__ . '/../api/config.php';
date_default_timezone_set($config['timezone'] ?? 'Asia/Kolkata');

$fresh = in_array('--fresh', $argv ?? [], true);
$adminPassword = getenv('SEED_ADMIN_PASSWORD');
$residentPassword = getenv('SEED_RESIDENT_PASSWORD');
if ($adminPassword === false || $adminPassword === '' || $residentPassword === false || $residentPassword === '') {
    throw new RuntimeException('Set SEED_ADMIN_PASSWORD and SEED_RESIDENT_PASSWORD before seeding the database.');
}

$serverDsn = sprintf('mysql:host=%s;port=%s;charset=utf8mb4', $config['db_host'], $config['db_port']);
$pdo = new PDO($serverDsn, $config['db_user'], $config['db_pass'], [
    PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
    PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
    PDO::ATTR_EMULATE_PREPARES => false,
]);

$dbName = preg_replace('/[^a-zA-Z0-9_]/', '', (string)$config['db_name']);
if ($fresh) {
    $pdo->exec("DROP DATABASE IF EXISTS `{$dbName}`");
}
$pdo->exec("CREATE DATABASE IF NOT EXISTS `{$dbName}` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci");
$pdo->exec("USE `{$dbName}`");
$pdo->exec("SET time_zone = '+05:30'");

$schemaSql = file_get_contents(__DIR__ . '/schema.sql');
if ($schemaSql === false) {
    throw new RuntimeException('Unable to read schema.sql');
}
$pdo->exec($schemaSql);

$existingCount = (int)$pdo->query('SELECT COUNT(*) FROM users')->fetchColumn();
if ($existingCount > 0) {
    echo "Database '{$dbName}' already initialized ({$existingCount} users). Pass --fresh to reset.\n";
    exit(0);
}

$community = $config['default_community'] ?? 'Sahyadri Greens Co-op Housing Society';
$adminHash = password_hash($adminPassword, PASSWORD_BCRYPT, ['cost' => 12]);
$resHash = password_hash($residentPassword, PASSWORD_BCRYPT, ['cost' => 12]);

// 1. Admin Account
$insUser = $pdo->prepare("
    INSERT INTO users (
        role, username, full_name, phone_normalized, phone_masked, password_hash,
        community_name, tower, floor_number, flat_number, join_comment, status, approved_at
    ) VALUES (
        :role, :username, :name, :pnorm, :pmask, :phash,
        :comm, :tower, :floor, :flat, :comment, :status, :app_at
    )
");

$nowStr = date('Y-m-d H:i:s');

$insUser->execute([
    ':role' => 'admin',
    ':username' => 'admin',
    ':name' => 'Society Admin (Managing Committee)',
    ':pnorm' => '9000000001',
    ':pmask' => '+91 ••••••••01',
    ':phash' => $adminHash,
    ':comm' => $community,
    ':tower' => 'Admin Office',
    ':floor' => 'G',
    ':flat' => 'MC-01',
    ':comment' => 'Official Sahyadri Greens Share Auto Portal Administrator',
    ':status' => 'approved',
    ':app_at' => $nowStr,
]);
$adminId = (int)$pdo->lastInsertId();

// 2. Shareable Invite Link
$inviteToken = 'inv_' . bin2hex(random_bytes(16));
$pdo->prepare('
    INSERT INTO invites (invite_token, community_name, label, created_by, max_uses, expires_at, is_active, uses_count)
    VALUES (:tok, :comm, :lbl, :uid, NULL, :exp, 1, 4)
')->execute([
    ':tok' => $inviteToken,
    ':comm' => $community,
    ':lbl' => 'Official Society WhatsApp & Lobby Invite',
    ':uid' => $adminId,
    ':exp' => (new DateTimeImmutable('+60 days'))->format('Y-m-d H:i:s'),
]);
$inviteId = (int)$pdo->lastInsertId();
echo "Generated invite token: {$inviteToken}\n";

// 2b. Default Admin Route Templates for Quick 1-Tap Ride Creation
$insTpl = $pdo->prepare('
    INSERT INTO ride_templates (community_name, title, pickup_point, drop_point, default_note, is_active, sort_order, created_by)
    VALUES (:comm, :title, :pick, :drop, :note, 1, :sort, :uid)
');
$defaultTemplates = [
    ['Main Gate 1 → Railway Station', 'Main Gate 1 Auto Stand', 'Local Railway Station', 1],
    ['Clubhouse Gate 2 → Metro Station', 'Clubhouse Gate 2', 'Metro Line Station (East)', 2],
    ['Main Gate 1 → Mindspace IT Park', 'Main Gate 1 (Kaali-Peeli Naka)', 'Mindspace / IT Park Circle', 3],
];
foreach ($defaultTemplates as $tpl) {
    $insTpl->execute([
        ':comm' => $community,
        ':title' => $tpl[0],
        ':pick' => $tpl[1],
        ':drop' => $tpl[2],
        ':note' => null,
        ':sort' => $tpl[3],
        ':uid' => $adminId,
    ]);
}

// 3. Approved Residents
$residentsData = [
    ['Rohan Deshmukh', '9820111221', '+91 ••••••••21', 'Tower A', '4', '402', 'Owner since 2022', 'approved', $adminId],
    ['Priya Kulkarni', '9820333443', '+91 ••••••••43', 'Tower B', '7', '704', 'Daily commuter to Metro & IT Park', 'approved', null], // will set approved_by Rohan
    ['Amit Joshi', '9820555665', '+91 ••••••••65', 'Tower C', '2', '201', 'Working at BKC / Station route', 'approved', $adminId],
    ['Sneha Patil', '9820777887', '+91 ••••••••87', 'Tower B', '7', '702', 'Shifted to B-702 last week, next door to Kulkarni family', 'approved', null],
    ['Vikram Sawant', '9820999009', '+91 ••••••••09', 'Tower D', '1', '104', 'Tenant in D-104', 'approved', $adminId],
];

$residentIds = [];
foreach ($residentsData as $idx => $r) {
    $approver = $r[8];
    if (($idx === 1 || $idx === 3) && isset($residentIds[0])) {
        $approver = $residentIds[0]; // Priya & Sneha approved by neighbour Rohan!
    }
    $pdo->prepare('
        INSERT INTO users (
            role, username, full_name, phone_normalized, phone_masked, password_hash,
            community_name, tower, floor_number, flat_number, join_comment, invite_id,
            status, approved_by, approved_at
        ) VALUES (
            "resident", NULL, :name, :pnorm, :pmask, :phash,
            :comm, :tower, :floor, :flat, :comment, :inv,
            :status, :app_by, :app_at
        )
    ')->execute([
        ':name' => $r[0],
        ':pnorm' => $r[1],
        ':pmask' => $r[2],
        ':phash' => $resHash,
        ':comm' => $community,
        ':tower' => $r[3],
        ':floor' => $r[4],
        ':flat' => $r[5],
        ':comment' => $r[6],
        ':inv' => $inviteId,
        ':status' => $r[7],
        ':app_by' => $approver,
        ':app_at' => $r[7] === 'approved' ? $nowStr : null,
    ]);
    $residentIds[] = (int)$pdo->lastInsertId();
}

[$rohanId, $priyaId, $amitId, $snehaId, $vikramId] = $residentIds;

// 4. Create Today's Share Auto Rides (dynamically timed ahead of current IST clock)
$today = date('Y-m-d');
$nowTs = time();
$endOfDayCap = strtotime($today . ' 23:58:00');

$makeWindow = static function (int $offsetStartMin, int $durationMin) use ($nowTs, $endOfDayCap): array {
    $st = min($nowTs + ($offsetStartMin * 60), $endOfDayCap - 600);
    $et = min($st + ($durationMin * 60), $endOfDayCap);
    if ($et <= $st) {
        $st = $endOfDayCap - 900;
        $et = $endOfDayCap - 60;
    }
    return [date('H:i:00', $st), date('H:i:00', $et)];
};

[$w1Start, $w1End] = $makeWindow(20, 20);
[$w2Start, $w2End] = $makeWindow(45, 20);
[$w3Start, $w3End] = $makeWindow(75, 25);

$insRide = $pdo->prepare('
    INSERT INTO rides (
        creator_user_id, community_name, pickup_point, drop_point,
        ride_date, start_time, end_time, seats_total, seats_taken, visibility_mode, note, status, created_at
    ) VALUES (
        :uid, :comm, :pick, :drop,
        :rdate, :st, :et, :total, :taken, :mode, :note, :status, :cat
    )
');

// Ride 1 (Older Full/Disabled Ride — 2/2 seats taken so it renders DISABLED)
$insRide->execute([
    ':uid' => $amitId,
    ':comm' => $community,
    ':pick' => 'Main Gate Auto Stand',
    ':drop' => 'Thane / Local Railway Station',
    ':rdate' => $today,
    ':st' => $w3Start,
    ':et' => $w3End,
    ':total' => 1,
    ':taken' => 1,
    ':mode' => 'public',
    ':note' => 'Auto booked at Gate 1, splitting meter fare equally.',
    ':status' => 'full',
    ':cat' => date('Y-m-d H:i:s', $nowTs - 600),
]);
$fullRideId = (int)$pdo->lastInsertId();

// Active booking on fullRideId by Rohan
$pdo->prepare("
    INSERT INTO ride_bookings (ride_id, passenger_user_id, seats_booked, status, call_count, booked_at)
    VALUES (:rid, :uid, 1, 'booked', 0, :bat)
")->execute([
    ':rid' => $fullRideId,
    ':uid' => $rohanId,
    ':bat' => date('Y-m-d H:i:s', $nowTs - 480),
]);
$pdo->prepare('UPDATE users SET total_bookings = 1 WHERE id = :id')->execute([':id' => $rohanId]);

// Ride 2 (Private Mode Open Ride — 2 seats available, creator identity hidden on public feed)
$insRide->execute([
    ':uid' => $priyaId,
    ':comm' => $community,
    ':pick' => 'Clubhouse Gate 2',
    ':drop' => 'Metro Line Station (East)',
    ':rdate' => $today,
    ':st' => $w2Start,
    ':et' => $w2End,
    ':total' => 2,
    ':taken' => 0,
    ':mode' => 'private',
    ':note' => 'Leaving sharp on time from Gate 2 security cabin.',
    ':status' => 'open',
    ':cat' => date('Y-m-d H:i:s', $nowTs - 300),
]);
$privateRideId = (int)$pdo->lastInsertId();

// Ride 3 (LATEST Active Open Ride — appears AT THE VERY TOP of the feed!)
$insRide->execute([
    ':uid' => $rohanId,
    ':comm' => $community,
    ':pick' => 'Main Gate 1 (Kaali-Peeli Naka)',
    ':drop' => 'Mindspace / IT Park Circle',
    ':rdate' => $today,
    ':st' => $w1Start,
    ':et' => $w1End,
    ':total' => 2,
    ':taken' => 0,
    ':mode' => 'public',
    ':note' => 'Share auto waiting near Gate 1 security boom barrier. Meter fare split equally 3 ways; taking the Eastern Express Highway flyover route to avoid junction traffic.',
    ':status' => 'open',
    ':cat' => date('Y-m-d H:i:s', $nowTs - 60),
]);
$latestRideId = (int)$pdo->lastInsertId();

// 5. Seed a realistic Book -> Call -> Cancel Suspect Incident on Vikram Sawant so Admin can inspect & test removal
$pdo->prepare("
    INSERT INTO ride_bookings (ride_id, passenger_user_id, seats_booked, status, call_count, first_called_at, last_called_at, booked_at, cancelled_at)
    VALUES (:rid, :uid, 1, 'cancelled', 2, :fcall, :lcall, :bat, :cat)
")->execute([
    ':rid' => $privateRideId,
    ':uid' => $vikramId,
    ':fcall' => date('Y-m-d H:i:s', $nowTs - 220),
    ':lcall' => date('Y-m-d H:i:s', $nowTs - 200),
    ':bat' => date('Y-m-d H:i:s', $nowTs - 250),
    ':cat' => date('Y-m-d H:i:s', $nowTs - 160),
]);
$suspectBookingId = (int)$pdo->lastInsertId();

$pdo->prepare('
    INSERT INTO call_logs (booking_id, ride_id, caller_user_id, receiver_user_id, ip_address, user_agent, created_at)
    VALUES (:bid, :rid, :caller, :recv, :ip, :ua, :cat)
')->execute([
    ':bid' => $suspectBookingId,
    ':rid' => $privateRideId,
    ':caller' => $vikramId,
    ':recv' => $priyaId,
    ':ip' => '103.212.144.18',
    ':ua' => 'Mozilla/5.0 (Linux; Android 14) Chrome/134.0 Mobile',
    ':cat' => date('Y-m-d H:i:s', $nowTs - 200),
]);

$pdo->prepare("
    INSERT INTO suspect_flags (user_id, ride_id, booking_id, flag_type, severity, details, status, created_at)
    VALUES (:uid, :rid, :bid, 'BOOK_CALL_CANCEL', 'high', :det, 'open', :cat)
")->execute([
    ':uid' => $vikramId,
    ':rid' => $privateRideId,
    ':bid' => $suspectBookingId,
    ':det' => "Resident booked Ride #{$privateRideId} (Clubhouse Gate 2 → Metro Line Station), clicked Call 2 time(s), and cancelled seat 40 seconds after calling.",
    ':cat' => date('Y-m-d H:i:s', $nowTs - 160),
]);

$pdo->prepare('
    UPDATE users
    SET is_suspect = 1,
        suspect_score = 50,
        suspect_reason = :reason,
        suspect_flagged_at = :fat,
        total_bookings = 1,
        total_cancellations = 1,
        total_calls_made = 2
    WHERE id = :uid
')->execute([
    ':reason' => 'Booked a seat, initiated phone call to ride creator, and then cancelled the seat.',
    ':fat' => date('Y-m-d H:i:s', $nowTs - 160),
    ':uid' => $vikramId,
]);

// Seed Audit Logs
$logStmt = $pdo->prepare('
    INSERT INTO activity_logs (actor_user_id, target_user_id, ride_id, action_type, description, ip_address, user_agent, created_at)
    VALUES (:actor, :target, :ride, :action, :desc, :ip, :ua, :cat)
');
$seedLogs = [
    [$adminId, null, null, 'INVITE_CREATED', "Admin created official society invite link for {$community}.", '127.0.0.1', date('Y-m-d H:i:s', $nowTs - 900)],
    [$rohanId, $priyaId, null, 'USER_APPROVED', 'Rohan Deshmukh (Tower A, Flat 402) approved Priya Kulkarni (Tower B, Floor 7, Flat 704).', '127.0.0.1', date('Y-m-d H:i:s', $nowTs - 800)],
    [$snehaId, $snehaId, null, 'USER_REGISTERED', "New join request from Sneha Patil ({$community}, Tower B, Floor 7, Flat 702).", '127.0.0.1', date('Y-m-d H:i:s', $nowTs - 700)],
    [$priyaId, null, $privateRideId, 'RIDE_CREATED', 'Priya Kulkarni posted a private ride: Clubhouse Gate 2 → Metro Line Station (East).', '127.0.0.1', date('Y-m-d H:i:s', $nowTs - 300)],
    [$vikramId, $priyaId, $privateRideId, 'CALL_INITIATED', 'Vikram Sawant (Tower D, Flat 104) tapped Call for Ride #' . $privateRideId . ' creator (+91 ••••••••43). Logged for community safety.', '103.212.144.18', date('Y-m-d H:i:s', $nowTs - 200)],
    [$vikramId, $vikramId, $privateRideId, 'SUSPECT_FLAGGED', 'SECURITY ALERT: Vikram Sawant (Tower D, Flat 104) flagged as SUSPECT for Book → Call → Cancel on Ride #' . $privateRideId . '.', '103.212.144.18', date('Y-m-d H:i:s', $nowTs - 160)],
    [$rohanId, null, $latestRideId, 'RIDE_CREATED', 'Rohan Deshmukh posted a public ride: Main Gate 1 (Kaali-Peeli Naka) → Mindspace / IT Park Circle.', '127.0.0.1', date('Y-m-d H:i:s', $nowTs - 60)],
];
foreach ($seedLogs as $lg) {
    $logStmt->execute([
        ':actor' => $lg[0],
        ':target' => $lg[1],
        ':ride' => $lg[2],
        ':action' => $lg[3],
        ':desc' => $lg[4],
        ':ip' => $lg[5],
        ':ua' => 'ShareAutoSeeder/1.0',
        ':cat' => $lg[6],
    ]);
}

echo "Database '{$dbName}' initialized and seeded successfully!\n";

