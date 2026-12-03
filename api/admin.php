<?php
declare(strict_types=1);

require_once __DIR__ . '/bootstrap.php';

$pdo = get_pdo();
$admin = require_admin($pdo);
$action = (string)($_GET['action'] ?? 'dashboard');

if ($action === 'dashboard') {
    require_method('GET');

    // Sync expired rides first
    $pdo->exec("
        UPDATE rides
        SET status = 'completed'
        WHERE status IN ('open', 'full')
          AND (ride_date < CURDATE() OR (ride_date = CURDATE() AND end_time < CURTIME()))
    ");

    $metrics = [
        'open_rides_today' => (int)$pdo->query("SELECT COUNT(*) FROM rides WHERE ride_date = CURDATE() AND status = 'open'")->fetchColumn(),
        'full_rides_today' => (int)$pdo->query("SELECT COUNT(*) FROM rides WHERE ride_date = CURDATE() AND status = 'full'")->fetchColumn(),
        'total_rides_today' => (int)$pdo->query("SELECT COUNT(*) FROM rides WHERE ride_date = CURDATE()")->fetchColumn(),
        'active_bookings_today' => (int)$pdo->query("
            SELECT COUNT(*) FROM ride_bookings b
            INNER JOIN rides r ON r.id = b.ride_id
            WHERE r.ride_date = CURDATE() AND b.status = 'booked'
        ")->fetchColumn(),
        'calls_today' => (int)$pdo->query("SELECT COUNT(*) FROM call_logs WHERE DATE(created_at) = CURDATE()")->fetchColumn(),
        'pending_approvals' => (int)$pdo->query("SELECT COUNT(*) FROM users WHERE status = 'pending'")->fetchColumn(),
        'approved_residents' => (int)$pdo->query("SELECT COUNT(*) FROM users WHERE role = 'resident' AND status = 'approved'")->fetchColumn(),
        'suspect_users' => (int)$pdo->query("SELECT COUNT(*) FROM users WHERE is_suspect = 1 AND status != 'removed'")->fetchColumn(),
        'removed_users' => (int)$pdo->query("SELECT COUNT(*) FROM users WHERE status = 'removed'")->fetchColumn(),
    ];

    json_response(['ok' => true, 'metrics' => $metrics]);
}

if ($action === 'suspects') {
    require_method('GET');

    $stmt = $pdo->query("
        SELECT
            u.id,
            u.full_name,
            u.phone_masked,
            u.community_name,
            u.tower,
            u.floor_number,
            u.flat_number,
            u.avatar_url,
            u.status,
            u.is_suspect,
            u.suspect_score,
            u.suspect_reason,
            u.suspect_flagged_at,
            u.total_bookings,
            u.total_cancellations,
            u.total_calls_made,
            u.total_reports,
            u.created_at,
            approver.full_name AS approved_by_name,
            approver.role AS approved_by_role,
            approver.tower AS approved_by_tower,
            approver.flat_number AS approved_by_flat
        FROM users u
        LEFT JOIN users approver ON approver.id = u.approved_by
        WHERE u.is_suspect = 1
        ORDER BY
            CASE WHEN u.status = 'removed' THEN 1 ELSE 0 END ASC,
            u.suspect_score DESC,
            u.suspect_flagged_at DESC
    ");
    $users = $stmt->fetchAll();

    // Fetch incident flags for these users
    $flagsByUser = [];
    if (!empty($users)) {
        $ids = array_map(static fn(array $u): int => (int)$u['id'], $users);
        $in = implode(',', array_fill(0, count($ids), '?'));
        $fStmt = $pdo->prepare("
            SELECT
                sf.*,
                r.pickup_point,
                r.drop_point,
                r.ride_date,
                r.start_time,
                creator.full_name AS ride_creator_name
            FROM suspect_flags sf
            LEFT JOIN rides r ON r.id = sf.ride_id
            LEFT JOIN users creator ON creator.id = r.creator_user_id
            WHERE sf.user_id IN ({$in})
            ORDER BY sf.created_at DESC
        ");
        $fStmt->execute($ids);
        foreach ($fStmt->fetchAll() as $f) {
            $flagsByUser[(int)$f['user_id']][] = [
                'id' => (int)$f['id'],
                'ride_id' => $f['ride_id'] !== null ? (int)$f['ride_id'] : null,
                'booking_id' => $f['booking_id'] !== null ? (int)$f['booking_id'] : null,
                'flag_type' => (string)$f['flag_type'],
                'severity' => (string)$f['severity'],
                'details' => (string)$f['details'],
                'status' => (string)$f['status'],
                'ride_summary' => $f['pickup_point']
                    ? sprintf('%s → %s (%s %s)', $f['pickup_point'], $f['drop_point'], $f['ride_date'], substr((string)$f['start_time'], 0, 5))
                    : null,
                'ride_creator' => $f['ride_creator_name']
                    ? (string)$f['ride_creator_name']
                    : null,
                'created_at' => (string)$f['created_at'],
            ];
        }
    }

    $result = array_map(static fn(array $u): array => [
        'id' => (int)$u['id'],
        'full_name' => (string)$u['full_name'],
        'phone_masked' => (string)$u['phone_masked'],
        'community_name' => (string)$u['community_name'],
        'tower' => (string)$u['tower'],
        'floor_number' => (string)$u['floor_number'],
        'flat_number' => (string)$u['flat_number'],
        'avatar_url' => $u['avatar_url'] ?? null,
        'status' => (string)$u['status'],
        'suspect_score' => (int)$u['suspect_score'],
        'suspect_reason' => $u['suspect_reason'],
        'suspect_flagged_at' => $u['suspect_flagged_at'],
        'total_bookings' => (int)$u['total_bookings'],
        'total_cancellations' => (int)$u['total_cancellations'],
        'total_calls_made' => (int)$u['total_calls_made'],
        'total_reports' => (int)($u['total_reports'] ?? 0),
        'approved_by_summary' => $u['approved_by_name']
            ? ($u['approved_by_role'] === 'admin'
                ? 'Admin'
                : sprintf('%s (%s, Flat %s)', $u['approved_by_name'], format_tower_label((string)$u['approved_by_tower']), $u['approved_by_flat']))
            : 'N/A',
        'flags' => $flagsByUser[(int)$u['id']] ?? [],
    ], $users);

    json_response(['ok' => true, 'suspects' => $result]);
}

if ($action === 'remove_user') {
    require_method('POST');
    $body = read_json_body();
    $targetId = (int)($body['user_id'] ?? 0);
    $reason = clean_text($body['reason'] ?? 'Removed by Admin due to suspicious booking/call/cancellation activity.', 255);

    if ($targetId <= 0) {
        json_error('Invalid user ID.', 400);
    }
    if ($targetId === (int)$admin['id']) {
        json_error('Admin cannot remove their own account.', 400);
    }

    try {
        $pdo->beginTransaction();

        $uStmt = $pdo->prepare('SELECT id, role, full_name, tower, flat_number, status FROM users WHERE id = :id FOR UPDATE');
        $uStmt->execute([':id' => $targetId]);
        $target = $uStmt->fetch();

        if (!$target) {
            $pdo->rollBack();
            json_error('User not found.', 404);
        }
        if ($target['role'] === 'admin') {
            $pdo->rollBack();
            json_error('Cannot remove an admin account.', 403);
        }

        // 1. Mark user as removed
        $pdo->prepare("
            UPDATE users
            SET status = 'removed',
                removed_by = :aid,
                removed_at = NOW(),
                removed_reason = :reason
            WHERE id = :uid
        ")->execute([
            ':aid' => (int)$admin['id'],
            ':reason' => $reason,
            ':uid' => $targetId,
        ]);

        // 2. Terminate all active sessions immediately
        $pdo->prepare('DELETE FROM user_sessions WHERE user_id = :uid')->execute([':uid' => $targetId]);

        // 3. Release any active seats booked by this user back to open rides!
        $activeBookings = $pdo->prepare("
            SELECT b.id, b.ride_id
            FROM ride_bookings b
            WHERE b.passenger_user_id = :uid AND b.status = 'booked'
            FOR UPDATE
        ");
        $activeBookings->execute([':uid' => $targetId]);
        foreach ($activeBookings->fetchAll() as $bk) {
            $pdo->prepare("UPDATE ride_bookings SET status = 'cancelled', cancelled_at = NOW() WHERE id = :bid")
                ->execute([':bid' => (int)$bk['id']]);
            $pdo->prepare("
                UPDATE rides
                SET seats_taken = GREATEST(0, seats_taken - 1),
                    status = CASE
                        WHEN status = 'full' AND ride_date = CURDATE() AND end_time >= CURTIME() THEN 'open'
                        ELSE status
                    END
                WHERE id = :rid
            ")->execute([':rid' => (int)$bk['ride_id']]);
        }

        // 4. Cancel any active rides posted by this removed user
        $pdo->prepare("UPDATE rides SET status = 'cancelled', seats_taken = 0 WHERE creator_user_id = :uid AND status IN ('open', 'full')")
            ->execute([':uid' => $targetId]);

        // 5. Mark open suspect flags as actioned
        $pdo->prepare("
            UPDATE suspect_flags
            SET status = 'actioned_removed', resolved_by = :aid, resolved_at = NOW()
            WHERE user_id = :uid AND status = 'open'
        ")->execute([':aid' => (int)$admin['id'], ':uid' => $targetId]);

        log_activity(
            $pdo,
            (int)$admin['id'],
            'USER_REMOVED',
            sprintf('Admin removed %s (Tower %s, Flat %s). Reason: %s', $target['full_name'], $target['tower'], $target['flat_number'], $reason),
            $targetId
        );

        $pdo->commit();
        json_response(['ok' => true, 'message' => sprintf('%s has been removed and all sessions revoked.', $target['full_name'])]);
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        error_log('Remove user error: ' . $e->getMessage());
        json_error('Failed to remove user.', 500);
    }
}

if ($action === 'clear_suspect') {
    require_method('POST');
    $body = read_json_body();
    $targetId = (int)($body['user_id'] ?? 0);
    if ($targetId <= 0) {
        json_error('Invalid user ID.', 400);
    }

    $pdo->beginTransaction();
    $pdo->prepare('UPDATE users SET is_suspect = 0, suspect_score = 0, suspect_reason = NULL WHERE id = :uid')->execute([':uid' => $targetId]);
    $pdo->prepare("UPDATE suspect_flags SET status = 'dismissed', resolved_by = :aid, resolved_at = NOW() WHERE user_id = :uid AND status = 'open'")
        ->execute([':aid' => (int)$admin['id'], ':uid' => $targetId]);
    log_activity($pdo, (int)$admin['id'], 'SUSPECT_DISMISSED', "Admin reviewed and cleared suspect flag for user #{$targetId}.", $targetId);
    $pdo->commit();

    json_response(['ok' => true, 'message' => 'Suspect flag cleared.']);
}

if ($action === 'restore_user') {
    require_method('POST');
    $body = read_json_body();
    $targetId = (int)($body['user_id'] ?? 0);
    if ($targetId <= 0) {
        json_error('Invalid user ID.', 400);
    }

    $pdo->prepare("
        UPDATE users
        SET status = 'approved', is_suspect = 0, suspect_score = 0, suspect_reason = NULL, removed_at = NULL, removed_reason = NULL
        WHERE id = :uid AND role = 'resident'
    ")->execute([':uid' => $targetId]);

    log_activity($pdo, (int)$admin['id'], 'USER_RESTORED', "Admin reinstated resident #{$targetId} to approved status.", $targetId);
    json_response(['ok' => true, 'message' => 'Resident account reinstated.']);
}

if ($action === 'users') {
    require_method('GET');
    $statusFilter = clean_text($_GET['status'] ?? 'all', 20);

    $sql = "
        SELECT
            u.id,
            u.role,
            u.full_name,
            u.phone_masked,
            u.community_name,
            u.tower,
            u.floor_number,
            u.flat_number,
            u.join_comment,
            u.avatar_url,
            u.status,
            u.approved_at,
            u.is_suspect,
            u.suspect_score,
            u.suspect_reason,
            u.removed_at,
            u.removed_reason,
            u.total_bookings,
            u.total_cancellations,
            u.total_calls_made,
            u.total_reports,
            u.created_at,
            approver.full_name AS approved_by_name,
            approver.role AS approved_by_role,
            approver.tower AS approved_by_tower,
            approver.flat_number AS approved_by_flat
        FROM users u
        LEFT JOIN users approver ON approver.id = u.approved_by
        WHERE u.role = 'resident'
    ";
    $params = [];
    if (in_array($statusFilter, ['pending', 'approved', 'removed', 'rejected'], true)) {
        $sql .= ' AND u.status = :st';
        $params[':st'] = $statusFilter;
    }
    $sql .= ' ORDER BY u.is_suspect DESC, u.created_at DESC LIMIT 300';

    $stmt = $pdo->prepare($sql);
    $stmt->execute($params);

    $users = array_map(static fn(array $u): array => [
        'id' => (int)$u['id'],
        'full_name' => (string)$u['full_name'],
        'phone_masked' => (string)$u['phone_masked'],
        'community_name' => (string)$u['community_name'],
        'tower' => (string)$u['tower'],
        'floor_number' => (string)$u['floor_number'],
        'flat_number' => (string)$u['flat_number'],
        'join_comment' => $u['join_comment'],
        'avatar_url' => $u['avatar_url'] ?? null,
        'status' => (string)$u['status'],
        'is_suspect' => (bool)$u['is_suspect'],
        'suspect_score' => (int)$u['suspect_score'],
        'suspect_reason' => $u['suspect_reason'],
        'removed_reason' => $u['removed_reason'],
        'total_bookings' => (int)$u['total_bookings'],
        'total_cancellations' => (int)$u['total_cancellations'],
        'total_calls_made' => (int)$u['total_calls_made'],
        'total_reports' => (int)($u['total_reports'] ?? 0),
        'approved_by_summary' => $u['approved_by_name']
            ? ($u['approved_by_role'] === 'admin'
                ? 'Admin'
                : sprintf('%s (%s, Flat %s)', $u['approved_by_name'], format_tower_label((string)$u['approved_by_tower']), $u['approved_by_flat']))
            : null,
        'created_at' => (string)$u['created_at'],
    ], $stmt->fetchAll());

    json_response(['ok' => true, 'users' => $users]);
}

if ($action === 'rides') {
    require_method('GET');
    $dateFilter = clean_text($_GET['date'] ?? date('Y-m-d'), 12);
    if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $dateFilter)) {
        $dateFilter = date('Y-m-d');
    }

    $stmt = $pdo->prepare("
        SELECT
            r.*,
            u.full_name AS creator_name
        FROM rides r
        INNER JOIN users u ON u.id = r.creator_user_id
        WHERE r.ride_date = :rdate
        ORDER BY r.created_at DESC, r.id DESC
        LIMIT 200
    ");
    $stmt->execute([':rdate' => $dateFilter]);
    $rideRows = $stmt->fetchAll();

    $bookingsByRide = [];
    $callsByRide = [];

    if (!empty($rideRows)) {
        $rideIds = array_map(static fn(array $r): int => (int)$r['id'], $rideRows);
        $in = implode(',', array_fill(0, count($rideIds), '?'));

        $bStmt = $pdo->prepare("
            SELECT
                b.*,
                u.full_name AS passenger_name,
                u.phone_masked AS passenger_phone_masked,
                u.tower AS passenger_tower,
                u.flat_number AS passenger_flat,
                u.is_suspect AS passenger_is_suspect
            FROM ride_bookings b
            INNER JOIN users u ON u.id = b.passenger_user_id
            WHERE b.ride_id IN ({$in})
            ORDER BY b.booked_at DESC
        ");
        $bStmt->execute($rideIds);
        foreach ($bStmt->fetchAll() as $b) {
            $bookingsByRide[(int)$b['ride_id']][] = [
                'id' => (int)$b['id'],
                'passenger_id' => (int)$b['passenger_user_id'],
                'passenger_name' => (string)$b['passenger_name'],
                'passenger_phone_masked' => (string)$b['passenger_phone_masked'],
                'passenger_flat' => sprintf('%s, Flat %s', format_tower_label((string)$b['passenger_tower']), $b['passenger_flat']),
                'passenger_is_suspect' => (bool)$b['passenger_is_suspect'],
                'status' => (string)$b['status'],
                'call_count' => (int)$b['call_count'],
                'booked_at' => (string)$b['booked_at'],
                'cancelled_at' => $b['cancelled_at'],
            ];
        }

        $cStmt = $pdo->prepare("
            SELECT
                c.*,
                caller.full_name AS caller_name,
                caller.phone_masked AS caller_phone_masked,
                caller.tower AS caller_tower,
                caller.flat_number AS caller_flat,
                recv.full_name AS receiver_name
            FROM call_logs c
            INNER JOIN users caller ON caller.id = c.caller_user_id
            INNER JOIN users recv ON recv.id = c.receiver_user_id
            WHERE c.ride_id IN ({$in})
            ORDER BY c.created_at DESC
        ");
        $cStmt->execute($rideIds);
        foreach ($cStmt->fetchAll() as $c) {
            $callsByRide[(int)$c['ride_id']][] = [
                'id' => (int)$c['id'],
                'caller_name' => (string)$c['caller_name'],
                'caller_flat' => sprintf('%s, Flat %s', format_tower_label((string)$c['caller_tower']), $c['caller_flat']),
                'caller_phone_masked' => (string)$c['caller_phone_masked'],
                'receiver_name' => (string)$c['receiver_name'],
                'ip_address' => (string)$c['ip_address'],
                'created_at' => (string)$c['created_at'],
            ];
        }
    }

    $rides = array_map(static fn(array $r): array => [
        'id' => (int)$r['id'],
        'community_name' => (string)$r['community_name'],
        'pickup_point' => (string)$r['pickup_point'],
        'drop_point' => (string)$r['drop_point'],
        'ride_date' => (string)$r['ride_date'],
        'start_time' => substr((string)$r['start_time'], 0, 5),
        'end_time' => substr((string)$r['end_time'], 0, 5),
        'seats_total' => (int)$r['seats_total'],
        'seats_taken' => (int)$r['seats_taken'],
        'note' => $r['note'],
        'status' => (string)$r['status'],
        'creator_name' => (string)$r['creator_name'],
        'created_at' => (string)$r['created_at'],
        'bookings' => $bookingsByRide[(int)$r['id']] ?? [],
        'calls' => $callsByRide[(int)$r['id']] ?? [],
    ], $rideRows);

    json_response(['ok' => true, 'date' => $dateFilter, 'rides' => $rides]);
}

if ($action === 'activity') {
    require_method('GET');
    $typeFilter = clean_text($_GET['type'] ?? 'all', 40);
    $userFilterId = isset($_GET['user_id']) && $_GET['user_id'] !== '' ? (int)$_GET['user_id'] : 0;
    $searchQuery = clean_text($_GET['search'] ?? '', 100);

    $sql = "
        SELECT
            a.id,
            a.actor_user_id,
            a.target_user_id,
            a.action_type,
            a.description,
            a.ride_id,
            a.ip_address,
            a.created_at,
            actor.full_name AS actor_name,
            actor.role AS actor_role,
            actor.tower AS actor_tower,
            actor.flat_number AS actor_flat,
            actor.phone_masked AS actor_phone_masked,
            actor.is_suspect AS actor_is_suspect,
            target.full_name AS target_name,
            target.role AS target_role,
            target.tower AS target_tower,
            target.flat_number AS target_flat,
            target.phone_masked AS target_phone_masked,
            target.is_suspect AS target_is_suspect
        FROM activity_logs a
        LEFT JOIN users actor ON actor.id = a.actor_user_id
        LEFT JOIN users target ON target.id = a.target_user_id
    ";
    $where = [];
    $params = [];

    if ($typeFilter !== '' && $typeFilter !== 'all') {
        $where[] = 'a.action_type = :t';
        $params[':t'] = $typeFilter;
    }

    if ($userFilterId > 0) {
        $where[] = '(a.actor_user_id = :uid1 OR a.target_user_id = :uid2)';
        $params[':uid1'] = $userFilterId;
        $params[':uid2'] = $userFilterId;
    }

    if ($searchQuery !== '') {
        $likeVal = '%' . $searchQuery . '%';
        $where[] = '(
            actor.full_name LIKE :q1
            OR target.full_name LIKE :q2
            OR actor.flat_number LIKE :q3
            OR target.flat_number LIKE :q4
            OR actor.tower LIKE :q5
            OR target.tower LIKE :q6
            OR actor.phone_masked LIKE :q7
            OR target.phone_masked LIKE :q8
            OR a.description LIKE :q9
            OR a.action_type LIKE :q10
        )';
        for ($i = 1; $i <= 10; $i++) {
            $params[":q{$i}"] = $likeVal;
        }
    }

    if (!empty($where)) {
        $sql .= ' WHERE ' . implode(' AND ', $where);
    }

    // When inspecting a specific user end-to-end, return up to 500 events
    $limit = $userFilterId > 0 ? 500 : 300;
    $sql .= " ORDER BY a.created_at DESC, a.id DESC LIMIT {$limit}";

    $stmt = $pdo->prepare($sql);
    $stmt->execute($params);

    $logs = array_map(static fn(array $row): array => [
        'id' => (int)$row['id'],
        'actor_user_id' => $row['actor_user_id'] !== null ? (int)$row['actor_user_id'] : null,
        'target_user_id' => $row['target_user_id'] !== null ? (int)$row['target_user_id'] : null,
        'action_type' => (string)$row['action_type'],
        'description' => (string)$row['description'],
        'ride_id' => $row['ride_id'] !== null ? (int)$row['ride_id'] : null,
        'ip_address' => (string)$row['ip_address'],
        'created_at' => (string)$row['created_at'],
        'actor_name' => $row['actor_name'] ? (string)$row['actor_name'] : 'System / Guest',
        'actor_badge' => $row['actor_role'] === 'admin'
            ? 'Admin'
            : ($row['actor_tower'] ? sprintf('%s • Flat %s', format_tower_label((string)$row['actor_tower']), $row['actor_flat']) : null),
        'actor_phone_masked' => $row['actor_phone_masked'],
        'actor_is_suspect' => (bool)$row['actor_is_suspect'],
        'target_name' => $row['target_name'] ? (string)$row['target_name'] : null,
        'target_badge' => $row['target_role'] === 'admin'
            ? 'Admin'
            : ($row['target_tower'] ? sprintf('%s • Flat %s', format_tower_label((string)$row['target_tower']), $row['target_flat']) : null),
        'target_phone_masked' => $row['target_phone_masked'],
        'target_is_suspect' => (bool)$row['target_is_suspect'],
    ], $stmt->fetchAll());

    $selectedUser = null;
    if ($userFilterId > 0) {
        $uStmt = $pdo->prepare("
            SELECT
                u.*,
                approver.full_name AS approved_by_name,
                approver.role AS approved_by_role,
                approver.tower AS approved_by_tower,
                approver.flat_number AS approved_by_flat,
                inv.invite_token,
                inv.label AS invite_label,
                (SELECT COUNT(*) FROM rides r WHERE r.creator_user_id = u.id) AS total_rides_posted,
                (SELECT COUNT(*) FROM call_logs c WHERE c.receiver_user_id = u.id) AS total_calls_received
            FROM users u
            LEFT JOIN users approver ON approver.id = u.approved_by
            LEFT JOIN invites inv ON inv.id = u.invite_id
            WHERE u.id = :uid
            LIMIT 1
        ");
        $uStmt->execute([':uid' => $userFilterId]);
        $uRow = $uStmt->fetch();

        if ($uRow) {
            $flStmt = $pdo->prepare("
                SELECT
                    sf.id,
                    sf.ride_id,
                    sf.booking_id,
                    sf.flag_type,
                    sf.severity,
                    sf.details,
                    sf.status,
                    sf.created_at,
                    r.pickup_point,
                    r.drop_point,
                    r.ride_date,
                    r.start_time,
                    creator.full_name AS ride_creator_name
                FROM suspect_flags sf
                LEFT JOIN rides r ON r.id = sf.ride_id
                LEFT JOIN users creator ON creator.id = r.creator_user_id
                WHERE sf.user_id = :uid
                ORDER BY sf.created_at DESC
            ");
            $flStmt->execute([':uid' => $userFilterId]);
            $uFlags = array_map(static fn(array $f): array => [
                'id' => (int)$f['id'],
                'ride_id' => $f['ride_id'] !== null ? (int)$f['ride_id'] : null,
                'booking_id' => $f['booking_id'] !== null ? (int)$f['booking_id'] : null,
                'flag_type' => (string)$f['flag_type'],
                'severity' => (string)$f['severity'],
                'details' => (string)$f['details'],
                'status' => (string)$f['status'],
                'ride_summary' => $f['pickup_point']
                    ? sprintf('%s → %s (%s %s)', $f['pickup_point'], $f['drop_point'], $f['ride_date'], substr((string)$f['start_time'], 0, 5))
                    : null,
                'ride_creator' => $f['ride_creator_name'] ? (string)$f['ride_creator_name'] : null,
                'created_at' => (string)$f['created_at'],
            ], $flStmt->fetchAll());

            // Fetch chronological end-to-end journey for this user (oldest -> newest) regardless of type filter
            $e2eStmt = $pdo->prepare("
                SELECT
                    a.id,
                    a.actor_user_id,
                    a.target_user_id,
                    a.action_type,
                    a.description,
                    a.ride_id,
                    a.ip_address,
                    a.created_at,
                    actor.full_name AS actor_name,
                    actor.role AS actor_role,
                    actor.tower AS actor_tower,
                    actor.flat_number AS actor_flat,
                    actor.phone_masked AS actor_phone_masked,
                    actor.is_suspect AS actor_is_suspect,
                    target.full_name AS target_name,
                    target.role AS target_role,
                    target.tower AS target_tower,
                    target.flat_number AS target_flat,
                    target.phone_masked AS target_phone_masked,
                    target.is_suspect AS target_is_suspect
                FROM activity_logs a
                LEFT JOIN users actor ON actor.id = a.actor_user_id
                LEFT JOIN users target ON target.id = a.target_user_id
                WHERE (a.actor_user_id = :uid1 OR a.target_user_id = :uid2)
                ORDER BY a.created_at ASC, a.id ASC
                LIMIT 500
            ");
            $e2eStmt->execute([':uid1' => $userFilterId, ':uid2' => $userFilterId]);
            $e2eTimeline = array_map(static fn(array $row): array => [
                'id' => (int)$row['id'],
                'actor_user_id' => $row['actor_user_id'] !== null ? (int)$row['actor_user_id'] : null,
                'target_user_id' => $row['target_user_id'] !== null ? (int)$row['target_user_id'] : null,
                'action_type' => (string)$row['action_type'],
                'description' => (string)$row['description'],
                'ride_id' => $row['ride_id'] !== null ? (int)$row['ride_id'] : null,
                'ip_address' => (string)$row['ip_address'],
                'created_at' => (string)$row['created_at'],
                'actor_name' => $row['actor_name'] ? (string)$row['actor_name'] : 'System / Guest',
                'actor_badge' => $row['actor_role'] === 'admin'
                    ? 'Admin'
                    : ($row['actor_tower'] ? sprintf('%s • Flat %s', format_tower_label((string)$row['actor_tower']), $row['actor_flat']) : null),
                'actor_phone_masked' => $row['actor_phone_masked'],
                'actor_is_suspect' => (bool)$row['actor_is_suspect'],
                'target_name' => $row['target_name'] ? (string)$row['target_name'] : null,
                'target_badge' => $row['target_role'] === 'admin'
                    ? 'Admin'
                    : ($row['target_tower'] ? sprintf('%s • Flat %s', format_tower_label((string)$row['target_tower']), $row['target_flat']) : null),
                'target_phone_masked' => $row['target_phone_masked'],
                'target_is_suspect' => (bool)$row['target_is_suspect'],
            ], $e2eStmt->fetchAll());

            $selectedUser = [
                'id' => (int)$uRow['id'],
                'role' => (string)$uRow['role'],
                'full_name' => (string)$uRow['full_name'],
                'phone_masked' => (string)$uRow['phone_masked'],
                'community_name' => (string)$uRow['community_name'],
                'tower' => (string)$uRow['tower'],
                'floor_number' => (string)$uRow['floor_number'],
                'flat_number' => (string)$uRow['flat_number'],
                'join_comment' => $uRow['join_comment'],
                'avatar_url' => $uRow['avatar_url'] ?? null,
                'status' => (string)$uRow['status'],
                'is_suspect' => (bool)$uRow['is_suspect'],
                'suspect_score' => (int)$uRow['suspect_score'],
                'suspect_reason' => $uRow['suspect_reason'],
                'suspect_flagged_at' => $uRow['suspect_flagged_at'],
                'removed_at' => $uRow['removed_at'],
                'removed_reason' => $uRow['removed_reason'],
                'total_rides_posted' => (int)$uRow['total_rides_posted'],
                'total_bookings' => (int)$uRow['total_bookings'],
                'total_cancellations' => (int)$uRow['total_cancellations'],
                'total_calls_made' => (int)$uRow['total_calls_made'],
                'total_calls_received' => (int)$uRow['total_calls_received'],
                'total_reports' => (int)($uRow['total_reports'] ?? 0),
                'invite_label' => $uRow['invite_label'] ?? $uRow['invite_token'] ?? null,
                'approved_by_summary' => $uRow['approved_by_name']
                    ? ($uRow['approved_by_role'] === 'admin'
                        ? 'Admin'
                        : sprintf('%s (%s, Flat %s)', $uRow['approved_by_name'], format_tower_label((string)$uRow['approved_by_tower']), $uRow['approved_by_flat']))
                    : ($uRow['role'] === 'admin' ? 'System' : 'Pending'),
                'approved_at' => $uRow['approved_at'],
                'created_at' => (string)$uRow['created_at'],
                'flags' => $uFlags,
                'end_to_end_timeline' => $e2eTimeline,
            ];
        }
    }

    // Build per-user activity summary list for "By User" grouping and User Search / Picker
    $userStatsStmt = $pdo->query("
        SELECT
            u.id,
            u.role,
            u.full_name,
            u.phone_masked,
            u.community_name,
            u.tower,
            u.floor_number,
            u.flat_number,
            u.avatar_url,
            u.status,
            u.is_suspect,
            u.suspect_score,
            u.total_bookings,
            u.total_cancellations,
            u.total_calls_made,
            u.total_reports,
            u.created_at,
            (
                SELECT COUNT(*)
                FROM activity_logs al
                WHERE al.actor_user_id = u.id OR al.target_user_id = u.id
            ) AS activity_count,
            (
                SELECT MAX(al2.created_at)
                FROM activity_logs al2
                WHERE al2.actor_user_id = u.id OR al2.target_user_id = u.id
            ) AS last_activity_at
        FROM users u
        ORDER BY u.is_suspect DESC, last_activity_at DESC, u.id ASC
    ");
    $userSummaries = array_map(static fn(array $u): array => [
        'id' => (int)$u['id'],
        'role' => (string)$u['role'],
        'full_name' => (string)$u['full_name'],
        'phone_masked' => (string)$u['phone_masked'],
        'community_name' => (string)$u['community_name'],
        'tower' => (string)$u['tower'],
        'floor_number' => (string)$u['floor_number'],
        'flat_number' => (string)$u['flat_number'],
        'avatar_url' => $u['avatar_url'] ?? null,
        'badge' => $u['role'] === 'admin'
            ? 'Admin'
            : sprintf('%s • Flat %s', format_tower_label((string)$u['tower']), $u['flat_number']),
        'status' => (string)$u['status'],
        'is_suspect' => (bool)$u['is_suspect'],
        'suspect_score' => (int)$u['suspect_score'],
        'total_bookings' => (int)$u['total_bookings'],
        'total_cancellations' => (int)$u['total_cancellations'],
        'total_calls_made' => (int)$u['total_calls_made'],
        'total_reports' => (int)($u['total_reports'] ?? 0),
        'activity_count' => (int)$u['activity_count'],
        'last_activity_at' => $u['last_activity_at'] ?? (string)$u['created_at'],
    ], $userStatsStmt->fetchAll());

    json_response([
        'ok' => true,
        'logs' => $logs,
        'selected_user' => $selectedUser,
        'user_summaries' => $userSummaries,
    ]);
}

if ($action === 'templates') {
    require_method('GET');
    $stmt = $pdo->query("
        SELECT id, community_name, title, pickup_point, drop_point, default_note, is_active, sort_order, created_at
        FROM ride_templates
        WHERE is_active = 1
        ORDER BY sort_order ASC, id ASC
    ");
    $templates = array_map(static fn(array $t): array => [
        'id' => (int)$t['id'],
        'community_name' => (string)$t['community_name'],
        'title' => (string)$t['title'],
        'pickup_point' => (string)$t['pickup_point'],
        'drop_point' => (string)$t['drop_point'],
        'default_note' => $t['default_note'] !== null ? (string)$t['default_note'] : null,
        'is_active' => (bool)$t['is_active'],
        'sort_order' => (int)$t['sort_order'],
        'created_at' => (string)$t['created_at'],
    ], $stmt->fetchAll());

    json_response(['ok' => true, 'templates' => $templates]);
}

if ($action === 'create_template') {
    require_method('POST');
    $body = read_json_body();

    $community = clean_text($body['community_name'] ?? $admin['community_name'], 150);
    $pickup = clean_text($body['pickup_point'] ?? '', 140);
    $drop = clean_text($body['drop_point'] ?? '', 140);
    $title = clean_text($body['title'] ?? '', 120);

    if (mb_strlen($pickup, 'UTF-8') < 2 || mb_strlen($drop, 'UTF-8') < 2) {
        json_error('Please enter both pickup point and destination for the route template.', 400);
    }
    if ($title === '') {
        $title = mb_substr("{$pickup} → {$drop}", 0, 120, 'UTF-8');
    }
    if ($community === '') {
        $community = (string)$admin['community_name'];
    }

    $maxSort = (int)$pdo->query('SELECT COALESCE(MAX(sort_order), 0) FROM ride_templates')->fetchColumn();
    $nextSort = $maxSort + 1;

    $ins = $pdo->prepare('
        INSERT INTO ride_templates (community_name, title, pickup_point, drop_point, default_note, is_active, sort_order, created_by)
        VALUES (:comm, :title, :pick, :drop, :note, 1, :sort, :uid)
    ');
    $ins->execute([
        ':comm' => $community,
        ':title' => $title,
        ':pick' => $pickup,
        ':drop' => $drop,
        ':note' => null,
        ':sort' => $nextSort,
        ':uid' => (int)$admin['id'],
    ]);
    $newId = (int)$pdo->lastInsertId();

    log_activity(
        $pdo,
        (int)$admin['id'],
        'TEMPLATE_CREATED',
        sprintf('Admin created ride route template "%s" (%s → %s).', $title, $pickup, $drop)
    );

    json_response([
        'ok' => true,
        'message' => 'Route template added! Residents can now select it in 1 tap.',
        'template' => [
            'id' => $newId,
            'community_name' => $community,
            'title' => $title,
            'pickup_point' => $pickup,
            'drop_point' => $drop,
            'default_note' => null,
            'is_active' => true,
            'sort_order' => $nextSort,
            'created_at' => date('Y-m-d H:i:s'),
        ],
    ], 201);
}

if ($action === 'delete_template') {
    require_method('POST');
    $body = read_json_body();
    $templateId = (int)($body['template_id'] ?? 0);
    if ($templateId <= 0) {
        json_error('Invalid template ID.', 400);
    }

    $tStmt = $pdo->prepare('SELECT title, pickup_point, drop_point FROM ride_templates WHERE id = :id LIMIT 1');
    $tStmt->execute([':id' => $templateId]);
    $tpl = $tStmt->fetch();

    if (!$tpl) {
        json_error('Template not found.', 404);
    }

    $pdo->prepare('DELETE FROM ride_templates WHERE id = :id')->execute([':id' => $templateId]);

    log_activity(
        $pdo,
        (int)$admin['id'],
        'TEMPLATE_DELETED',
        sprintf('Admin removed ride route template "%s".', $tpl['title'])
    );

    json_response(['ok' => true, 'message' => 'Route template removed.']);
}

json_error('Unknown admin action.', 404);

