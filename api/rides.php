<?php
declare(strict_types=1);

require_once __DIR__ . '/bootstrap.php';

$pdo = get_pdo();
$action = (string)($_GET['action'] ?? 'list');

function expire_past_rides(PDO $pdo): void {
    $pdo->exec("
        UPDATE rides
        SET status = 'completed'
        WHERE status IN ('open', 'full')
          AND (ride_date < CURDATE() OR (ride_date = CURDATE() AND end_time < CURTIME()))
    ");
}

function parse_time_hhmm(string $val): ?string {
    $val = trim($val);
    if (!preg_match('/^([01]\d|2[0-3]):([0-5]\d)(?::([0-5]\d))?$/', $val, $m)) {
        return null;
    }
    return sprintf('%s:%s:00', $m[1], $m[2]);
}

if ($action === 'list') {
    require_method('GET');
    $actor = require_approved_user($pdo);
    expire_past_rides($pdo);

    $today = date('Y-m-d');
    $nowTime = date('H:i:s');

    if ($actor['role'] === 'admin' && !empty($_GET['all_communities'])) {
        $stmt = $pdo->prepare("
            SELECT
                r.*,
                u.full_name AS creator_name,
                u.avatar_url AS creator_avatar_url
            FROM rides r
            INNER JOIN users u ON u.id = r.creator_user_id
            WHERE r.ride_date = :today
            ORDER BY
                CASE
                    WHEN r.status = 'open' AND r.seats_taken < r.seats_total AND r.end_time >= :now1 THEN 0
                    WHEN r.status = 'full' AND r.end_time >= :now2 THEN 1
                    ELSE 2
                END ASC,
                r.created_at DESC,
                r.id DESC
        ");
        $stmt->execute([':today' => $today, ':now1' => $nowTime, ':now2' => $nowTime]);
    } else {
        $stmt = $pdo->prepare("
            SELECT
                r.*,
                u.full_name AS creator_name,
                u.avatar_url AS creator_avatar_url
            FROM rides r
            INNER JOIN users u ON u.id = r.creator_user_id
            WHERE r.ride_date = :today
              AND r.community_name = :comm
            ORDER BY
                CASE
                    WHEN r.status = 'open' AND r.seats_taken < r.seats_total AND r.end_time >= :now1 THEN 0
                    WHEN r.status = 'full' AND r.end_time >= :now2 THEN 1
                    ELSE 2
                END ASC,
                r.created_at DESC,
                r.id DESC
        ");
        $stmt->execute([
            ':today' => $today,
            ':comm' => $actor['community_name'],
            ':now1' => $nowTime,
            ':now2' => $nowTime,
        ]);
    }

    $rows = $stmt->fetchAll();

    // Fetch actor's active bookings today to annotate cards & check conflicts client-side cleanly
    $myBkStmt = $pdo->prepare("
        SELECT b.id AS booking_id, b.ride_id, b.call_count, b.booked_at, r.start_time, r.end_time
        FROM ride_bookings b
        INNER JOIN rides r ON r.id = b.ride_id
        WHERE b.passenger_user_id = :uid
          AND b.status = 'booked'
          AND r.ride_date = :today
          AND r.status IN ('open', 'full')
    ");
    $myBkStmt->execute([':uid' => (int)$actor['id'], ':today' => $today]);
    $myBookingsRaw = $myBkStmt->fetchAll();

    $myBookingsByRide = [];
    foreach ($myBookingsRaw as $mb) {
        $myBookingsByRide[(int)$mb['ride_id']] = [
            'booking_id' => (int)$mb['booking_id'],
            'call_count' => (int)$mb['call_count'],
            'booked_at' => (string)$mb['booked_at'],
            'start_time' => substr((string)$mb['start_time'], 0, 5),
            'end_time' => substr((string)$mb['end_time'], 0, 5),
        ];
    }

    // Fetch passenger names for rides created by actor
    $rideIdsOwned = [];
    foreach ($rows as $r) {
        if ((int)$r['creator_user_id'] === (int)$actor['id'] || $actor['role'] === 'admin') {
            $rideIdsOwned[] = (int)$r['id'];
        }
    }

    $passengersByRide = [];
    if (!empty($rideIdsOwned)) {
        $placeholders = implode(',', array_fill(0, count($rideIdsOwned), '?'));
        $pStmt = $pdo->prepare("
            SELECT
                b.id AS booking_id,
                b.ride_id,
                b.passenger_user_id,
                b.booked_at,
                u.full_name,
                u.avatar_url
            FROM ride_bookings b
            INNER JOIN users u ON u.id = b.passenger_user_id
            WHERE b.ride_id IN ({$placeholders})
              AND b.status = 'booked'
            ORDER BY b.booked_at ASC
        ");
        $pStmt->execute($rideIdsOwned);
        foreach ($pStmt->fetchAll() as $p) {
            $passengersByRide[(int)$p['ride_id']][] = [
                'booking_id' => (int)$p['booking_id'],
                'user_id' => (int)$p['passenger_user_id'],
                'full_name' => (string)$p['full_name'],
                'avatar_url' => $p['avatar_url'] ?? null,
                'booked_at' => (string)$p['booked_at'],
            ];
        }
    }

    $rides = [];
    foreach ($rows as $r) {
        $rideId = (int)$r['id'];
        $isCreator = ((int)$r['creator_user_id'] === (int)$actor['id']);
        $myBooking = $myBookingsByRide[$rideId] ?? null;

        $seatsTotal = (int)$r['seats_total'];
        $seatsTaken = (int)$r['seats_taken'];
        $seatsRemaining = max(0, $seatsTotal - $seatsTaken);

        $isFull = ($seatsTaken >= $seatsTotal || $r['status'] === 'full');
        $isExpired = ($r['status'] === 'completed' || (string)$r['end_time'] < $nowTime);
        $isCancelled = ($r['status'] === 'cancelled');
        $isDisabled = ($isFull || $isExpired || $isCancelled);

        $disableReason = null;
        if ($isCancelled) {
            $disableReason = 'CANCELLED';
        } elseif ($isExpired) {
            $disableReason = 'EXPIRED';
        } elseif ($isFull) {
            $disableReason = 'FULL';
        }

        // Check time-range overlap with user's other active bookings
        $conflictBooking = null;
        if (!$myBooking && !$isCreator) {
            foreach ($myBookingsRaw as $mb) {
                if ((string)$mb['start_time'] < (string)$r['end_time'] && (string)$mb['end_time'] > (string)$r['start_time']) {
                    $conflictBooking = substr((string)$mb['start_time'], 0, 5) . ' – ' . substr((string)$mb['end_time'], 0, 5);
                    break;
                }
            }
        }

        $rides[] = [
            'id' => $rideId,
            'community_name' => (string)$r['community_name'],
            'pickup_point' => (string)$r['pickup_point'],
            'drop_point' => (string)$r['drop_point'],
            'ride_date' => (string)$r['ride_date'],
            'start_time' => substr((string)$r['start_time'], 0, 5),
            'end_time' => substr((string)$r['end_time'], 0, 5),
            'seats_total' => $seatsTotal,
            'seats_taken' => $seatsTaken,
            'seats_remaining' => $seatsRemaining,
            'note' => $r['note'],
            'status' => (string)$r['status'],
            'is_disabled' => $isDisabled,
            'disable_reason' => $disableReason,
            'is_mine' => $isCreator,
            'my_booking' => $myBooking,
            'time_conflict_window' => $conflictBooking,
            'creator' => [
                'id' => (int)$r['creator_user_id'],
                'display_name' => (string)$r['creator_name'],
                'avatar_url' => $r['creator_avatar_url'] ?? null,
            ],
            'passengers' => $passengersByRide[$rideId] ?? [],
            'created_at' => (string)$r['created_at'],
        ];
    }

    $tplStmt = $pdo->prepare("
        SELECT id, community_name, title, pickup_point, drop_point, default_note, sort_order
        FROM ride_templates
        WHERE is_active = 1
          AND (community_name = :comm OR :is_admin = 1)
        ORDER BY sort_order ASC, id ASC
    ");
    $tplStmt->execute([
        ':comm' => (string)$actor['community_name'],
        ':is_admin' => $actor['role'] === 'admin' ? 1 : 0,
    ]);
    $tplRows = $tplStmt->fetchAll();
    if (empty($tplRows)) {
        $tplRows = $pdo->query("
            SELECT id, community_name, title, pickup_point, drop_point, default_note, sort_order
            FROM ride_templates
            WHERE is_active = 1
            ORDER BY sort_order ASC, id ASC
        ")->fetchAll();
    }
    $rideTemplates = array_map(static fn(array $t): array => [
        'id' => (int)$t['id'],
        'community_name' => (string)$t['community_name'],
        'title' => (string)$t['title'],
        'pickup_point' => (string)$t['pickup_point'],
        'drop_point' => (string)$t['drop_point'],
        'default_note' => $t['default_note'] !== null ? (string)$t['default_note'] : null,
        'sort_order' => (int)$t['sort_order'],
    ], $tplRows);

    json_response([
        'ok' => true,
        'today' => $today,
        'server_time' => substr($nowTime, 0, 5),
        'rides' => $rides,
        'my_active_bookings' => array_values($myBookingsByRide),
        'ride_templates' => $rideTemplates,
    ]);
}

if ($action === 'create') {
    require_method('POST');
    $actor = require_approved_user($pdo);
    $body = read_json_body();

    enforce_rate_limit($pdo, 'create_ride_user', (string)$actor['id'], 12, 3600, 300);

    // Strictly enforce TODAY ONLY rule (no future or past dates)
    $today = date('Y-m-d');
    if (!empty($body['ride_date']) && trim((string)$body['ride_date']) !== $today) {
        json_error('Rides can only be created for today (' . $today . '). Future dates are not allowed.', 400);
    }

    $templateId = (int)($body['template_id'] ?? 0);
    $pickup = clean_text($body['pickup_point'] ?? '', 140);
    $drop = clean_text($body['drop_point'] ?? '', 140);
    $noteProvided = array_key_exists('note', $body);
    $note = clean_text($body['note'] ?? '', 280, true);

    if ($templateId > 0) {
        $tplLookup = $pdo->prepare('SELECT pickup_point, drop_point FROM ride_templates WHERE id = :id AND is_active = 1 LIMIT 1');
        $tplLookup->execute([':id' => $templateId]);
        if ($tplRow = $tplLookup->fetch()) {
            if ($pickup === '') {
                $pickup = (string)$tplRow['pickup_point'];
            }
            if ($drop === '') {
                $drop = (string)$tplRow['drop_point'];
            }
        }
    }

    $startsInMins = isset($body['starts_in_mins']) && $body['starts_in_mins'] !== null && $body['starts_in_mins'] !== ''
        ? (int)$body['starts_in_mins']
        : null;

    if ($startsInMins !== null) {
        if (!in_array($startsInMins, [5, 10, 15, 30], true) && ($startsInMins < 1 || $startsInMins > 120)) {
            json_error('Please select a valid departure countdown (5, 10, 15, or 30 mins).', 400);
        }
        $nowTs = time();
        $endOfDayCap = strtotime($today . ' 23:59:00');
        $startTs = min($nowTs + ($startsInMins * 60), $endOfDayCap - 60);
        $endTs = min($startTs + (20 * 60), $endOfDayCap);
        if ($endTs <= $startTs) {
            $startTs = max($nowTs, $endOfDayCap - 300);
            $endTs = $endOfDayCap;
        }
        $startTime = date('H:i:00', $startTs);
        $endTime = date('H:i:00', $endTs);
    } else {
        $startTime = parse_time_hhmm((string)($body['start_time'] ?? ''));
        $endTime = parse_time_hhmm((string)($body['end_time'] ?? ''));
    }

    $seatsTotal = (int)($body['seats_total'] ?? 0);
    $mode = 'public';

    if (mb_strlen($pickup, 'UTF-8') < 2 || mb_strlen($drop, 'UTF-8') < 2) {
        json_error('Please select a route template or enter pickup and destination.', 400);
    }
    if ($startTime === null || $endTime === null) {
        json_error('Please enter valid departure time window (HH:MM).', 400);
    }
    if ($endTime <= $startTime) {
        json_error('End time of departure window must be after start time (within today).', 400);
    }

    // Check start time is not more than 5 minutes in the past today
    $gracePast = (new DateTimeImmutable('now'))->modify('-5 minutes')->format('H:i:s');
    if ($startTime < $gracePast) {
        json_error('Departure time cannot be in the past. Please choose an upcoming time today.', 400);
    }

    // Limit time window to max 3 hours so someone doesn't block an entire day
    $startSec = strtotime("1970-01-01 {$startTime} UTC");
    $endSec = strtotime("1970-01-01 {$endTime} UTC");
    if (($endSec - $startSec) > 10800) {
        json_error('Ride time range should be within a 3-hour departure window.', 400);
    }

    if ($seatsTotal < 1 || $seatsTotal > 4) {
        json_error('Seats available must be between 1 and 4.', 400);
    }

    try {
        $pdo->beginTransaction();
        expire_past_rides($pdo);

        // Prevent creator from posting overlapping active rides or conflicting with an active booked seat
        $overlapRide = $pdo->prepare("
            SELECT id, start_time, end_time FROM rides
            WHERE creator_user_id = :uid
              AND ride_date = :today
              AND status IN ('open', 'full')
              AND start_time < :end_t
              AND end_time > :start_t
            LIMIT 1
            FOR UPDATE
        ");
        $overlapRide->execute([
            ':uid' => (int)$actor['id'],
            ':today' => $today,
            ':end_t' => $endTime,
            ':start_t' => $startTime,
        ]);
        if ($overlapRow = $overlapRide->fetch()) {
            $pdo->rollBack();
            $win = substr((string)$overlapRow['start_time'], 0, 5) . ' – ' . substr((string)$overlapRow['end_time'], 0, 5);
            json_error("You already have an active posted ride overlapping this time range ({$win}).", 409);
        }

        $overlapBk = $pdo->prepare("
            SELECT r.start_time, r.end_time
            FROM ride_bookings b
            INNER JOIN rides r ON r.id = b.ride_id
            WHERE b.passenger_user_id = :uid
              AND b.status = 'booked'
              AND r.ride_date = :today
              AND r.status IN ('open', 'full')
              AND r.start_time < :end_t
              AND r.end_time > :start_t
            LIMIT 1
            FOR UPDATE
        ");
        $overlapBk->execute([
            ':uid' => (int)$actor['id'],
            ':today' => $today,
            ':end_t' => $endTime,
            ':start_t' => $startTime,
        ]);
        if ($bkRow = $overlapBk->fetch()) {
            $pdo->rollBack();
            $win = substr((string)$bkRow['start_time'], 0, 5) . ' – ' . substr((string)$bkRow['end_time'], 0, 5);
            json_error("You already hold a booked seat in an overlapping time range ({$win}).", 409);
        }

        $ins = $pdo->prepare("
            INSERT INTO rides (
                creator_user_id, community_name, pickup_point, drop_point,
                ride_date, start_time, end_time, seats_total, seats_taken, visibility_mode, note, status
            ) VALUES (
                :uid, :comm, :pickup, :drop,
                :rdate, :st, :et, :seats, 0, :mode, :note, 'open'
            )
        ");
        $ins->execute([
            ':uid' => (int)$actor['id'],
            ':comm' => (string)$actor['community_name'],
            ':pickup' => $pickup,
            ':drop' => $drop,
            ':rdate' => $today,
            ':st' => $startTime,
            ':et' => $endTime,
            ':seats' => $seatsTotal,
            ':mode' => $mode,
            ':note' => $note !== '' ? $note : null,
        ]);
        $rideId = (int)$pdo->lastInsertId();

        log_activity(
            $pdo,
            (int)$actor['id'],
            'RIDE_CREATED',
            sprintf('%s posted a ride: %s → %s (%s–%s, %d seats).', $actor['full_name'], $pickup, $drop, substr($startTime, 0, 5), substr($endTime, 0, 5), $seatsTotal),
            null,
            $rideId,
            ['seats_total' => $seatsTotal]
        );

        $pdo->commit();

        json_response([
            'ok' => true,
            'message' => 'Your Share Auto ride is now live at the top of the community stand!',
            'ride_id' => $rideId,
        ], 201);
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        error_log('Create ride error: ' . $e->getMessage());
        json_error('Could not publish ride. Please try again.', 500);
    }
}

if ($action === 'book') {
    require_method('POST');
    $actor = require_approved_user($pdo);
    $body = read_json_body();
    $rideId = (int)($body['ride_id'] ?? 0);

    if ($rideId <= 0) {
        json_error('Invalid ride ID.', 400);
    }

    enforce_rate_limit($pdo, 'book_seat_user', (string)$actor['id'], 15, 600, 300);

    try {
        $pdo->beginTransaction();
        expire_past_rides($pdo);

        // Lock target ride row to prevent concurrent overbooking race conditions
        $rStmt = $pdo->prepare('SELECT * FROM rides WHERE id = :id FOR UPDATE');
        $rStmt->execute([':id' => $rideId]);
        $ride = $rStmt->fetch();

        if (!$ride) {
            $pdo->rollBack();
            json_error('Ride not found.', 404);
        }

        if ($actor['role'] !== 'admin' && strcasecmp((string)$ride['community_name'], (string)$actor['community_name']) !== 0) {
            $pdo->rollBack();
            json_error('You can only book rides within your gated community.', 403);
        }

        if ((int)$ride['creator_user_id'] === (int)$actor['id']) {
            $pdo->rollBack();
            json_error('You cannot book a seat on a ride you posted.', 400);
        }

        if ($ride['ride_date'] !== date('Y-m-d') || $ride['status'] === 'completed' || (string)$ride['end_time'] < date('H:i:s')) {
            $pdo->rollBack();
            json_error('This ride window has already ended.', 409);
        }

        if ($ride['status'] === 'cancelled') {
            $pdo->rollBack();
            json_error('This ride was cancelled by the creator.', 409);
        }

        if ($ride['status'] === 'full' || (int)$ride['seats_taken'] >= (int)$ride['seats_total']) {
            $pdo->rollBack();
            json_error('All seats on this auto are already full.', 409);
        }

        // Lock user's bookings today to strictly enforce:
        // 1) One seat per person per ride
        // 2) One seat per person between overlapping time ranges!
        $conflictStmt = $pdo->prepare("
            SELECT b.id, b.ride_id, r.start_time, r.end_time, r.pickup_point, r.drop_point
            FROM ride_bookings b
            INNER JOIN rides r ON r.id = b.ride_id
            WHERE b.passenger_user_id = :uid
              AND b.status = 'booked'
              AND r.ride_date = :today
              AND r.status IN ('open', 'full')
              AND r.start_time < :end_t
              AND r.end_time > :start_t
            LIMIT 1
            FOR UPDATE
        ");
        $conflictStmt->execute([
            ':uid' => (int)$actor['id'],
            ':today' => date('Y-m-d'),
            ':end_t' => $ride['end_time'],
            ':start_t' => $ride['start_time'],
        ]);
        $conflict = $conflictStmt->fetch();

        if ($conflict) {
            $pdo->rollBack();
            if ((int)$conflict['ride_id'] === $rideId) {
                json_error('You have already taken a seat on this ride (1 seat per resident).', 409);
            }
            $win = substr((string)$conflict['start_time'], 0, 5) . ' – ' . substr((string)$conflict['end_time'], 0, 5);
            json_error("You already have an active seat booked between {$win}. Only one seat can be held per time range.", 409);
        }

        // Also ensure user hasn't posted an overlapping ride themselves
        $ownOverlap = $pdo->prepare("
            SELECT start_time, end_time FROM rides
            WHERE creator_user_id = :uid
              AND ride_date = :today
              AND status IN ('open', 'full')
              AND start_time < :end_t
              AND end_time > :start_t
            LIMIT 1
        ");
        $ownOverlap->execute([
            ':uid' => (int)$actor['id'],
            ':today' => date('Y-m-d'),
            ':end_t' => $ride['end_time'],
            ':start_t' => $ride['start_time'],
        ]);
        if ($ownRow = $ownOverlap->fetch()) {
            $pdo->rollBack();
            $win = substr((string)$ownRow['start_time'], 0, 5) . ' – ' . substr((string)$ownRow['end_time'], 0, 5);
            json_error("You have your own active ride posted during {$win}.", 409);
        }

        $insBk = $pdo->prepare("
            INSERT INTO ride_bookings (ride_id, passenger_user_id, seats_booked, status, call_count)
            VALUES (:rid, :uid, 1, 'booked', 0)
        ");
        $insBk->execute([
            ':rid' => $rideId,
            ':uid' => (int)$actor['id'],
        ]);
        $bookingId = (int)$pdo->lastInsertId();

        $newTaken = ((int)$ride['seats_taken']) + 1;
        $newStatus = ($newTaken >= (int)$ride['seats_total']) ? 'full' : 'open';

        $updRide = $pdo->prepare('UPDATE rides SET seats_taken = :taken, status = :st WHERE id = :id');
        $updRide->execute([
            ':taken' => $newTaken,
            ':st' => $newStatus,
            ':id' => $rideId,
        ]);

        $updUser = $pdo->prepare('UPDATE users SET total_bookings = total_bookings + 1 WHERE id = :id');
        $updUser->execute([':id' => (int)$actor['id']]);

        log_activity(
            $pdo,
            (int)$actor['id'],
            'SEAT_BOOKED',
            sprintf('%s booked 1 seat on Ride #%d (%s → %s). Occupancy: %d/%d.', $actor['full_name'], $rideId, $ride['pickup_point'], $ride['drop_point'], $newTaken, (int)$ride['seats_total']),
            (int)$ride['creator_user_id'],
            $rideId,
            ['booking_id' => $bookingId, 'new_status' => $newStatus]
        );

        $pdo->commit();

        json_response([
            'ok' => true,
            'message' => $newStatus === 'full'
                ? 'Seat booked! You took the final seat — this ride is now marked Full.'
                : 'Seat confirmed! You can now coordinate with the ride creator using the Call button.',
            'booking_id' => $bookingId,
            'ride_status' => $newStatus,
        ]);
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        error_log('Book seat error: ' . $e->getMessage());
        json_error('Unable to reserve seat right now.', 500);
    }
}

if ($action === 'cancel_booking') {
    require_method('POST');
    $actor = require_approved_user($pdo);
    $body = read_json_body();
    $rideId = (int)($body['ride_id'] ?? 0);

    if ($rideId <= 0) {
        json_error('Invalid ride ID.', 400);
    }

    try {
        $pdo->beginTransaction();

        $bkStmt = $pdo->prepare("
            SELECT * FROM ride_bookings
            WHERE ride_id = :rid AND passenger_user_id = :uid AND status = 'booked'
            ORDER BY id DESC
            LIMIT 1
            FOR UPDATE
        ");
        $bkStmt->execute([':rid' => $rideId, ':uid' => (int)$actor['id']]);
        $booking = $bkStmt->fetch();

        if (!$booking) {
            $pdo->rollBack();
            json_error('No active seat booking found on this ride.', 404);
        }

        $rStmt = $pdo->prepare('SELECT * FROM rides WHERE id = :id FOR UPDATE');
        $rStmt->execute([':id' => $rideId]);
        $ride = $rStmt->fetch();

        // Mark booking cancelled
        $updBk = $pdo->prepare("UPDATE ride_bookings SET status = 'cancelled', cancelled_at = NOW() WHERE id = :id");
        $updBk->execute([':id' => (int)$booking['id']]);

        // Release seat back to open so others can take it!
        if ($ride) {
            $newTaken = max(0, ((int)$ride['seats_taken']) - 1);
            $stillTodayActive = ($ride['ride_date'] === date('Y-m-d') && (string)$ride['end_time'] >= date('H:i:s'));
            $nextStatus = $ride['status'];
            if ($ride['status'] === 'full' && $newTaken < (int)$ride['seats_total'] && $stillTodayActive) {
                $nextStatus = 'open';
            }

            $updRide = $pdo->prepare('UPDATE rides SET seats_taken = :taken, status = :st WHERE id = :id');
            $updRide->execute([
                ':taken' => $newTaken,
                ':st' => $nextStatus,
                ':id' => $rideId,
            ]);
        }

        $updUser = $pdo->prepare('UPDATE users SET total_cancellations = total_cancellations + 1 WHERE id = :id');
        $updUser->execute([':id' => (int)$actor['id']]);

        log_activity(
            $pdo,
            (int)$actor['id'],
            'SEAT_CANCELLED',
            sprintf('%s cancelled their seat on Ride #%d (%s → %s). Seat returned to open pool.', $actor['full_name'], $rideId, $ride['pickup_point'] ?? '', $ride['drop_point'] ?? ''),
            $ride ? (int)$ride['creator_user_id'] : null,
            $rideId,
            ['booking_id' => (int)$booking['id'], 'call_count_before_cancel' => (int)$booking['call_count']]
        );

        // =========================================================================
        // SUSPECT DETECTION ENGINE
        // Rule 1 (High Severity): Booked seat -> Clicked Call (captured number) -> Cancelled seat!
        // Rule 2 (Medium Severity): >= 3 seat cancellations in a single day.
        // =========================================================================
        $callCountOnBooking = (int)$booking['call_count'];
        if ($callCountOnBooking > 0) {
            $reason = 'Booked a seat, initiated phone call to ride creator, and then cancelled the seat.';
            $details = sprintf(
                'Resident booked Ride #%d (%s → %s at %s), clicked Call %d time(s) (last call at %s), and cancelled at %s.',
                $rideId,
                $ride['pickup_point'] ?? 'Gate',
                $ride['drop_point'] ?? 'Drop',
                isset($ride['start_time']) ? substr((string)$ride['start_time'], 0, 5) : '--:--',
                $callCountOnBooking,
                (string)($booking['last_called_at'] ?? 'recorded'),
                date('Y-m-d H:i:s')
            );

            $flagStmt = $pdo->prepare("
                INSERT INTO suspect_flags (user_id, ride_id, booking_id, flag_type, severity, details, status)
                VALUES (:uid, :rid, :bid, 'BOOK_CALL_CANCEL', 'high', :details, 'open')
            ");
            $flagStmt->execute([
                ':uid' => (int)$actor['id'],
                ':rid' => $rideId,
                ':bid' => (int)$booking['id'],
                ':details' => $details,
            ]);

            $markUser = $pdo->prepare('
                UPDATE users
                SET is_suspect = 1,
                    suspect_score = suspect_score + 50,
                    suspect_reason = :reason,
                    suspect_flagged_at = NOW()
                WHERE id = :uid
            ');
            $markUser->execute([
                ':reason' => $reason,
                ':uid' => (int)$actor['id'],
            ]);

            log_activity(
                $pdo,
                (int)$actor['id'],
                'SUSPECT_FLAGGED',
                sprintf('SECURITY ALERT: %s (%s, Flat %s) flagged as SUSPECT for Book → Call → Cancel on Ride #%d.', $actor['full_name'], format_tower_label((string)$actor['tower']), $actor['flat_number'], $rideId),
                (int)$actor['id'],
                $rideId,
                ['flag_type' => 'BOOK_CALL_CANCEL', 'call_count' => $callCountOnBooking]
            );
        } else {
            // Check repeated cancellations today
            $cntStmt = $pdo->prepare("
                SELECT COUNT(*) FROM ride_bookings
                WHERE passenger_user_id = :uid
                  AND status = 'cancelled'
                  AND DATE(cancelled_at) = CURDATE()
            ");
            $cntStmt->execute([':uid' => (int)$actor['id']]);
            $cancelsToday = (int)$cntStmt->fetchColumn();

            if ($cancelsToday >= 3) {
                $reason = "Repeated booking and cancellation pattern ({$cancelsToday} cancellations today).";
                $flagStmt = $pdo->prepare("
                    INSERT INTO suspect_flags (user_id, ride_id, booking_id, flag_type, severity, details, status)
                    VALUES (:uid, :rid, :bid, 'REPEATED_CANCEL', 'medium', :details, 'open')
                ");
                $flagStmt->execute([
                    ':uid' => (int)$actor['id'],
                    ':rid' => $rideId,
                    ':bid' => (int)$booking['id'],
                    ':details' => "Cancelled {$cancelsToday} booked seats on " . date('Y-m-d') . '.',
                ]);

                $markUser = $pdo->prepare('
                    UPDATE users
                    SET is_suspect = 1,
                        suspect_score = suspect_score + 20,
                        suspect_reason = COALESCE(suspect_reason, :reason),
                        suspect_flagged_at = NOW()
                    WHERE id = :uid
                ');
                $markUser->execute([
                    ':reason' => $reason,
                    ':uid' => (int)$actor['id'],
                ]);

                log_activity(
                    $pdo,
                    (int)$actor['id'],
                    'SUSPECT_FLAGGED',
                    sprintf('SECURITY NOTICE: %s flagged for %d rapid seat cancellations today.', $actor['full_name'], $cancelsToday),
                    (int)$actor['id'],
                    $rideId
                );
            }
        }

        $pdo->commit();

        json_response([
            'ok' => true,
            'message' => 'Your seat has been cancelled and returned to open availability.',
        ]);
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        error_log('Cancel booking error: ' . $e->getMessage());
        json_error('Could not cancel seat right now.', 500);
    }
}

if ($action === 'call') {
    require_method('POST');
    $actor = require_approved_user($pdo);
    $body = read_json_body();
    $rideId = (int)($body['ride_id'] ?? 0);

    if ($rideId <= 0) {
        json_error('Invalid ride ID.', 400);
    }

    // Strict rate limit on caller endpoint to prevent number harvesting
    enforce_rate_limit($pdo, 'call_creator_user', (string)$actor['id'], 8, 600, 600);

    try {
        $pdo->beginTransaction();
        expire_past_rides($pdo);

        // Verify caller currently holds an active 'booked' seat on this ride today
        $stmt = $pdo->prepare("
            SELECT
                b.id AS booking_id,
                b.call_count,
                r.id AS ride_id,
                r.creator_user_id,
                r.pickup_point,
                r.drop_point,
                r.ride_date,
                r.status AS ride_status,
                u.full_name AS creator_name,
                u.phone_normalized AS creator_phone_normalized,
                u.phone_masked AS creator_phone_masked
            FROM ride_bookings b
            INNER JOIN rides r ON r.id = b.ride_id
            INNER JOIN users u ON u.id = r.creator_user_id
            WHERE b.ride_id = :rid
              AND b.passenger_user_id = :uid
              AND b.status = 'booked'
            LIMIT 1
            FOR UPDATE
        ");
        $stmt->execute([
            ':rid' => $rideId,
            ':uid' => (int)$actor['id'],
        ]);
        $row = $stmt->fetch();

        if (!$row) {
            $pdo->rollBack();
            json_error('Only passengers with an active booked seat on this ride can call the ride creator.', 403);
        }

        if ($row['ride_date'] !== date('Y-m-d') || !in_array($row['ride_status'], ['open', 'full'], true)) {
            $pdo->rollBack();
            json_error('Calls are only permitted for active rides today.', 403);
        }

        // 1. Capture call event in backend audit table BEFORE returning dial URI
        $insCall = $pdo->prepare('
            INSERT INTO call_logs (booking_id, ride_id, caller_user_id, receiver_user_id, ip_address, user_agent)
            VALUES (:bid, :rid, :caller, :receiver, :ip, :ua)
        ');
        $insCall->execute([
            ':bid' => (int)$row['booking_id'],
            ':rid' => $rideId,
            ':caller' => (int)$actor['id'],
            ':receiver' => (int)$row['creator_user_id'],
            ':ip' => get_client_ip(),
            ':ua' => get_user_agent(),
        ]);

        // 2. Update booking call counters
        $updBk = $pdo->prepare('
            UPDATE ride_bookings
            SET call_count = call_count + 1,
                first_called_at = COALESCE(first_called_at, NOW()),
                last_called_at = NOW()
            WHERE id = :bid
        ');
        $updBk->execute([':bid' => (int)$row['booking_id']]);

        $updUser = $pdo->prepare('UPDATE users SET total_calls_made = total_calls_made + 1 WHERE id = :uid');
        $updUser->execute([':uid' => (int)$actor['id']]);

        log_activity(
            $pdo,
            (int)$actor['id'],
            'CALL_INITIATED',
            sprintf('%s (%s, Flat %s) tapped Call for Ride #%d creator (%s). Logged for community safety.', $actor['full_name'], format_tower_label((string)$actor['tower']), $actor['flat_number'], $rideId, $row['creator_name']),
            (int)$row['creator_user_id'],
            $rideId,
            ['booking_id' => (int)$row['booking_id']]
        );

        // Check if caller already booked & cancelled a seat today (catches Book -> Cancel -> Book -> Call sequence too!)
        $priorCancelStmt = $pdo->prepare("
            SELECT COUNT(*) FROM ride_bookings
            WHERE passenger_user_id = :uid
              AND status = 'cancelled'
              AND DATE(cancelled_at) = CURDATE()
        ");
        $priorCancelStmt->execute([':uid' => (int)$actor['id']]);
        $priorCancelsToday = (int)$priorCancelStmt->fetchColumn();

        if ($priorCancelsToday > 0) {
            $reason = 'Booked and cancelled seat(s) and initiated phone call to ride creator.';
            $details = sprintf(
                'Resident had %d seat cancellation(s) today and initiated a call on Ride #%d (%s → %s).',
                $priorCancelsToday,
                $rideId,
                $row['pickup_point'],
                $row['drop_point']
            );
            $pdo->prepare("
                INSERT INTO suspect_flags (user_id, ride_id, booking_id, flag_type, severity, details, status)
                VALUES (:uid, :rid, :bid, 'BOOK_CALL_CANCEL', 'high', :details, 'open')
            ")->execute([
                ':uid' => (int)$actor['id'],
                ':rid' => $rideId,
                ':bid' => (int)$row['booking_id'],
                ':details' => $details,
            ]);
            $pdo->prepare('
                UPDATE users
                SET is_suspect = 1,
                    suspect_score = suspect_score + 50,
                    suspect_reason = :reason,
                    suspect_flagged_at = NOW()
                WHERE id = :uid
            ')->execute([
                ':reason' => $reason,
                ':uid' => (int)$actor['id'],
            ]);
            log_activity(
                $pdo,
                (int)$actor['id'],
                'SUSPECT_FLAGGED',
                sprintf('SECURITY ALERT: %s (Tower %s, Flat %s) flagged as SUSPECT for Booking + Cancelling + Calling on Ride #%d.', $actor['full_name'], $actor['tower'], $actor['flat_number'], $rideId),
                (int)$actor['id'],
                $rideId
            );
        }

        // Check if caller called >= 4 distinct creators today (potential harvesting anomaly)
        $distinctStmt = $pdo->prepare('
            SELECT COUNT(DISTINCT receiver_user_id)
            FROM call_logs
            WHERE caller_user_id = :uid AND DATE(created_at) = CURDATE()
        ');
        $distinctStmt->execute([':uid' => (int)$actor['id']]);
        $distinctCreatorsCalled = (int)$distinctStmt->fetchColumn();
        if ($distinctCreatorsCalled >= 4) {
            $flagStmt = $pdo->prepare("
                INSERT INTO suspect_flags (user_id, ride_id, booking_id, flag_type, severity, details, status)
                VALUES (:uid, :rid, :bid, 'EXCESSIVE_CALLS', 'medium', :details, 'open')
            ");
            $flagStmt->execute([
                ':uid' => (int)$actor['id'],
                ':rid' => $rideId,
                ':bid' => (int)$row['booking_id'],
                ':details' => "Initiated calls to {$distinctCreatorsCalled} different ride creators in a single day.",
            ]);
            $pdo->prepare("
                UPDATE users
                SET is_suspect = 1,
                    suspect_score = suspect_score + 25,
                    suspect_reason = COALESCE(suspect_reason, 'Unusually high number of creator calls in one day'),
                    suspect_flagged_at = NOW()
                WHERE id = :uid
            ")->execute([':uid' => (int)$actor['id']]);
        }

        $pdo->commit();

        $dialUri = 'tel:' . format_e164_dial((string)$row['creator_phone_normalized']);

        json_response([
            'ok' => true,
            'dial_uri' => $dialUri,
            'masked_target' => (string)$row['creator_phone_masked'],
            'logged' => true,
        ]);
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        error_log('Call action error: ' . $e->getMessage());
        json_error('Could not initiate call right now.', 500);
    }
}

if ($action === 'cancel_ride') {
    require_method('POST');
    $actor = require_approved_user($pdo);
    $body = read_json_body();
    $rideId = (int)($body['ride_id'] ?? 0);

    if ($rideId <= 0) {
        json_error('Invalid ride ID.', 400);
    }

    try {
        $pdo->beginTransaction();

        $rStmt = $pdo->prepare('SELECT * FROM rides WHERE id = :id FOR UPDATE');
        $rStmt->execute([':id' => $rideId]);
        $ride = $rStmt->fetch();

        if (!$ride) {
            $pdo->rollBack();
            json_error('Ride not found.', 404);
        }

        if ($actor['role'] !== 'admin' && (int)$ride['creator_user_id'] !== (int)$actor['id']) {
            $pdo->rollBack();
            json_error('Only the ride creator or Admin can cancel this ride.', 403);
        }

        if (!in_array($ride['status'], ['open', 'full'], true)) {
            $pdo->rollBack();
            json_error('Ride is no longer active.', 409);
        }

        $pdo->prepare("UPDATE rides SET status = 'cancelled', seats_taken = 0 WHERE id = :id")->execute([':id' => $rideId]);
        $pdo->prepare("UPDATE ride_bookings SET status = 'cancelled', cancelled_at = NOW() WHERE ride_id = :id AND status = 'booked'")->execute([':id' => $rideId]);

        log_activity(
            $pdo,
            (int)$actor['id'],
            'RIDE_CANCELLED',
            sprintf('%s cancelled Ride #%d (%s → %s).', $actor['full_name'], $rideId, $ride['pickup_point'], $ride['drop_point']),
            null,
            $rideId
        );

        $pdo->commit();
        json_response(['ok' => true, 'message' => 'Ride has been cancelled.']);
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        error_log('Cancel ride error: ' . $e->getMessage());
        json_error('Could not cancel ride.', 500);
    }
}

if ($action === 'report_user') {
    require_method('POST');
    $actor = require_approved_user($pdo);
    $body = read_json_body();

    $reportedUserId = (int)($body['reported_user_id'] ?? 0);
    $rideId = isset($body['ride_id']) && (int)$body['ride_id'] > 0 ? (int)$body['ride_id'] : null;
    $reason = clean_text($body['reason'] ?? '', 120);
    $details = clean_text($body['details'] ?? '', 400, true);

    if ($reportedUserId <= 0) {
        json_error('Invalid user selected for report.', 400);
    }
    if ($reportedUserId === (int)$actor['id']) {
        json_error('You cannot report your own account.', 400);
    }
    if ($reason === '') {
        json_error('Please select a reason for reporting this user.', 400);
    }

    enforce_rate_limit($pdo, 'report_user', (string)$actor['id'], 10, 3600, 300);

    try {
        $pdo->beginTransaction();

        $uStmt = $pdo->prepare('SELECT id, role, full_name, community_name, tower, flat_number, status, total_reports FROM users WHERE id = :id FOR UPDATE');
        $uStmt->execute([':id' => $reportedUserId]);
        $target = $uStmt->fetch();

        if (!$target || $target['role'] === 'admin') {
            $pdo->rollBack();
            json_error('Target resident account not found.', 404);
        }

        if ($actor['role'] !== 'admin' && strcasecmp((string)$target['community_name'], (string)$actor['community_name']) !== 0) {
            $pdo->rollBack();
            json_error('You can only report members within your community.', 403);
        }

        // Insert report record
        $insRep = $pdo->prepare('
            INSERT INTO user_reports (reporter_user_id, reported_user_id, ride_id, reason, details)
            VALUES (:reporter, :reported, :ride, :reason, :details)
        ');
        $insRep->execute([
            ':reporter' => (int)$actor['id'],
            ':reported' => $reportedUserId,
            ':ride' => $rideId,
            ':reason' => $reason,
            ':details' => $details !== '' ? $details : null,
        ]);

        // Update total_reports counter on target user
        $pdo->prepare('UPDATE users SET total_reports = total_reports + 1 WHERE id = :id')
            ->execute([':id' => $reportedUserId]);

        $cntStmt = $pdo->prepare('SELECT COUNT(*) FROM user_reports WHERE reported_user_id = :id');
        $cntStmt->execute([':id' => $reportedUserId]);
        $totalReports = (int)$cntStmt->fetchColumn();

        log_activity(
            $pdo,
            (int)$actor['id'],
            'USER_REPORTED',
            sprintf('%s reported %s: %s%s', $actor['full_name'], $target['full_name'], $reason, $details !== '' ? " ({$details})" : ''),
            $reportedUserId,
            $rideId,
            ['reason' => $reason, 'total_reports' => $totalReports]
        );

        // Multiple reports (>= 2) automatically escalate the user to Suspect!
        $flaggedAsSuspect = false;
        if ($totalReports >= 2) {
            $flaggedAsSuspect = true;
            $suspectReason = sprintf('Reported %d times by community members (latest: %s).', $totalReports, $reason);
            $flagDetails = sprintf(
                'Report #%d by %s: %s%s',
                $totalReports,
                $actor['full_name'],
                $reason,
                $details !== '' ? " — {$details}" : ''
            );

            $pdo->prepare("
                INSERT INTO suspect_flags (user_id, ride_id, booking_id, flag_type, severity, details, status)
                VALUES (:uid, :rid, NULL, 'USER_REPORTED', :sev, :details, 'open')
            ")->execute([
                ':uid' => $reportedUserId,
                ':rid' => $rideId,
                ':sev' => $totalReports >= 3 ? 'high' : 'medium',
                ':details' => $flagDetails,
            ]);

            $pdo->prepare('
                UPDATE users
                SET is_suspect = 1,
                    suspect_score = suspect_score + 40,
                    suspect_reason = :reason,
                    suspect_flagged_at = NOW()
                WHERE id = :uid
            ')->execute([
                ':reason' => $suspectReason,
                ':uid' => $reportedUserId,
            ]);

            log_activity(
                $pdo,
                (int)$actor['id'],
                'SUSPECT_FLAGGED',
                sprintf('ALERT: %s flagged as SUSPECT after %d community reports.', $target['full_name'], $totalReports),
                $reportedUserId,
                $rideId,
                ['flag_type' => 'USER_REPORTED', 'total_reports' => $totalReports]
            );
        }

        $pdo->commit();

        json_response([
            'ok' => true,
            'message' => $flaggedAsSuspect
                ? 'Report submitted. Due to multiple reports, this account has been flagged for Admin safety review.'
                : 'Report submitted to Community Admin for safety review.',
            'total_reports' => $totalReports,
            'is_suspect' => $flaggedAsSuspect,
        ]);
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        error_log('Report user error: ' . $e->getMessage());
        json_error('Could not submit report right now.', 500);
    }
}

json_error('Unknown rides action.', 404);

