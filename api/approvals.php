<?php
declare(strict_types=1);

require_once __DIR__ . '/bootstrap.php';

$pdo = get_pdo();
$action = (string)($_GET['action'] ?? 'pending');

if ($action === 'pending') {
    require_method('GET');
    $actor = require_approved_user($pdo);

    if ($actor['role'] === 'admin') {
        $stmt = $pdo->query("
            SELECT
                id, full_name, phone_masked, community_name, tower, floor_number, flat_number, join_comment, created_at
            FROM users
            WHERE status = 'pending'
            ORDER BY created_at DESC
        ");
    } else {
        // Approved residents only see pending joiners for their own gated community
        $stmt = $pdo->prepare("
            SELECT
                id, full_name, phone_masked, community_name, tower, floor_number, flat_number, join_comment, created_at
            FROM users
            WHERE status = 'pending'
              AND community_name = :comm
              AND id != :me
            ORDER BY created_at DESC
        ");
        $stmt->execute([
            ':comm' => $actor['community_name'],
            ':me' => (int)$actor['id'],
        ]);
    }

    $rows = $stmt->fetchAll();
    // Notice: phone_normalized is NEVER selected or transmitted; only phone_masked + flat details + comment!
    $pending = array_map(static fn(array $r): array => [
        'id' => (int)$r['id'],
        'full_name' => (string)$r['full_name'],
        'phone_masked' => (string)$r['phone_masked'],
        'community_name' => (string)$r['community_name'],
        'tower' => (string)$r['tower'],
        'floor_number' => (string)$r['floor_number'],
        'flat_number' => (string)$r['flat_number'],
        'join_comment' => $r['join_comment'],
        'created_at' => (string)$r['created_at'],
    ], $rows);

    json_response(['ok' => true, 'pending_users' => $pending]);
}

if ($action === 'approve') {
    require_method('POST');
    $actor = require_approved_user($pdo);
    $body = read_json_body();
    $targetId = (int)($body['user_id'] ?? 0);
    $declarationAccepted = filter_var($body['declaration_accepted'] ?? false, FILTER_VALIDATE_BOOLEAN);

    if ($targetId <= 0) {
        json_error('Invalid user ID.', 400);
    }
    if (!$declarationAccepted) {
        json_error('You must accept the mandatory verification declaration before approving this resident.', 422);
    }
    if ($targetId === (int)$actor['id']) {
        json_error('You cannot approve your own membership request.', 403);
    }

    try {
        $pdo->beginTransaction();

        $stmt = $pdo->prepare('SELECT id, full_name, community_name, tower, floor_number, flat_number, status FROM users WHERE id = :id FOR UPDATE');
        $stmt->execute([':id' => $targetId]);
        $target = $stmt->fetch();

        if (!$target) {
            $pdo->rollBack();
            json_error('User request not found.', 404);
        }

        if ($target['status'] !== 'pending') {
            $pdo->rollBack();
            json_error("This request has already been {$target['status']}.", 409);
        }

        if ($actor['role'] !== 'admin' && strcasecmp((string)$target['community_name'], (string)$actor['community_name']) !== 0) {
            $pdo->rollBack();
            json_error('You can only approve neighbours within your own gated community.', 403);
        }

        $upd = $pdo->prepare("
            UPDATE users
            SET status = 'approved',
                approved_by = :approver,
                approved_at = NOW()
            WHERE id = :id
        ");
        $upd->execute([
            ':approver' => (int)$actor['id'],
            ':id' => $targetId,
        ]);

        $approverRoleLabel = $actor['role'] === 'admin'
            ? 'Admin'
            : sprintf('%s (%s, Flat %s)', $actor['full_name'], format_tower_label((string)$actor['tower']), $actor['flat_number']);

        log_activity(
            $pdo,
            (int)$actor['id'],
            'USER_APPROVED',
            sprintf('%s approved %s (%s, Floor %s, Flat %s).', $approverRoleLabel, $target['full_name'], format_tower_label((string)$target['tower']), $target['floor_number'], $target['flat_number']),
            $targetId
        );

        $pdo->commit();

        json_response([
            'ok' => true,
            'message' => sprintf('%s (Tower %s, Flat %s) is now an approved community member!', $target['full_name'], $target['tower'], $target['flat_number']),
        ]);
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        error_log('Approve error: ' . $e->getMessage());
        json_error('Unable to approve member right now.', 500);
    }
}

if ($action === 'reject') {
    require_method('POST');
    $admin = require_admin($pdo);
    $body = read_json_body();
    $targetId = (int)($body['user_id'] ?? 0);

    if ($targetId <= 0) {
        json_error('Invalid user ID.', 400);
    }

    $stmt = $pdo->prepare("UPDATE users SET status = 'rejected' WHERE id = :id AND status = 'pending'");
    $stmt->execute([':id' => $targetId]);
    if ($stmt->rowCount() === 0) {
        json_error('Pending user not found or already processed.', 404);
    }

    // Destroy any pending sessions
    $del = $pdo->prepare('DELETE FROM user_sessions WHERE user_id = :id');
    $del->execute([':id' => $targetId]);

    log_activity($pdo, (int)$admin['id'], 'USER_REJECTED', "Admin declined pending registration #{$targetId}.", $targetId);
    json_response(['ok' => true, 'message' => 'Membership request declined.']);
}

json_error('Unknown approvals action.', 404);

