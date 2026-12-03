<?php
declare(strict_types=1);

require_once __DIR__ . '/bootstrap.php';

$pdo = get_pdo();
$action = (string)($_GET['action'] ?? 'validate');

if ($action === 'validate') {
    require_method('GET');
    $token = clean_text($_GET['token'] ?? '', 80);
    if ($token === '') {
        json_error('Missing invite token.', 400);
    }

    $stmt = $pdo->prepare('
        SELECT
            i.id,
            i.community_name,
            i.label,
            i.max_uses,
            i.uses_count,
            i.expires_at,
            i.is_active,
            u.full_name AS inviter_name
        FROM invites i
        INNER JOIN users u ON u.id = i.created_by
        WHERE i.invite_token = :token
        LIMIT 1
    ');
    $stmt->execute([':token' => $token]);
    $invite = $stmt->fetch();

    if (!$invite || !(bool)$invite['is_active']) {
        json_error('This invite link is invalid or has been revoked.', 404);
    }
    if (!empty($invite['expires_at']) && new DateTimeImmutable((string)$invite['expires_at']) <= new DateTimeImmutable('now')) {
        json_error('This invite link has expired. Ask your Community Admin for a fresh link.', 410);
    }
    if ($invite['max_uses'] !== null && (int)$invite['uses_count'] >= (int)$invite['max_uses']) {
        json_error('This invite link has reached its maximum number of uses.', 410);
    }

    json_response([
        'ok' => true,
        'invite' => [
            'community_name' => (string)$invite['community_name'],
            'label' => $invite['label'],
            'inviter_name' => (string)$invite['inviter_name'],
            'expires_at' => $invite['expires_at'],
        ],
    ]);
}

if ($action === 'list') {
    require_method('GET');
    require_admin($pdo);

    $stmt = $pdo->query('
        SELECT
            i.id,
            i.invite_token,
            i.community_name,
            i.label,
            i.max_uses,
            i.uses_count,
            i.expires_at,
            i.is_active,
            i.created_at,
            u.full_name AS created_by_name
        FROM invites i
        INNER JOIN users u ON u.id = i.created_by
        ORDER BY i.is_active DESC, i.created_at DESC
        LIMIT 100
    ');
    $rows = $stmt->fetchAll();

    $invites = array_map(static fn(array $r): array => [
        'id' => (int)$r['id'],
        'invite_token' => (string)$r['invite_token'],
        'community_name' => (string)$r['community_name'],
        'label' => $r['label'],
        'max_uses' => $r['max_uses'] !== null ? (int)$r['max_uses'] : null,
        'uses_count' => (int)$r['uses_count'],
        'expires_at' => $r['expires_at'],
        'is_active' => (bool)$r['is_active'],
        'created_at' => (string)$r['created_at'],
        'created_by_name' => (string)$r['created_by_name'],
    ], $rows);

    json_response(['ok' => true, 'invites' => $invites]);
}

if ($action === 'create') {
    require_method('POST');
    $admin = require_admin($pdo);
    $body = read_json_body();

    $communityName = clean_text($body['community_name'] ?? '', 150);
    $label = clean_text($body['label'] ?? '', 120);
    $expiresInDays = isset($body['expires_in_days']) && $body['expires_in_days'] !== '' ? (int)$body['expires_in_days'] : 30;
    $maxUses = isset($body['max_uses']) && $body['max_uses'] !== '' && (int)$body['max_uses'] > 0 ? (int)$body['max_uses'] : null;

    if (mb_strlen($communityName, 'UTF-8') < 3) {
        $communityName = (string)$admin['community_name'];
    }

    $expiresAt = null;
    if ($expiresInDays > 0 && $expiresInDays <= 365) {
        $expiresAt = (new DateTimeImmutable('now'))->modify("+{$expiresInDays} days")->format('Y-m-d H:i:s');
    }

    $token = 'inv_' . bin2hex(random_bytes(16));

    $stmt = $pdo->prepare('
        INSERT INTO invites (invite_token, community_name, label, created_by, max_uses, expires_at, is_active)
        VALUES (:token, :comm, :label, :uid, :maxu, :exp, 1)
    ');
    $stmt->execute([
        ':token' => $token,
        ':comm' => $communityName,
        ':label' => $label !== '' ? $label : null,
        ':uid' => (int)$admin['id'],
        ':maxu' => $maxUses,
        ':exp' => $expiresAt,
    ]);

    $inviteId = (int)$pdo->lastInsertId();
    log_activity(
        $pdo,
        (int)$admin['id'],
        'INVITE_CREATED',
        sprintf('Admin created invite link for "%s"%s.', $communityName, $label !== '' ? " ({$label})" : ''),
        null,
        null,
        ['invite_id' => $inviteId, 'community_name' => $communityName]
    );

    json_response([
        'ok' => true,
        'invite' => [
            'id' => $inviteId,
            'invite_token' => $token,
            'community_name' => $communityName,
            'label' => $label !== '' ? $label : null,
            'max_uses' => $maxUses,
            'uses_count' => 0,
            'expires_at' => $expiresAt,
            'is_active' => true,
        ],
    ], 201);
}

if ($action === 'revoke') {
    require_method('POST');
    $admin = require_admin($pdo);
    $body = read_json_body();
    $inviteId = (int)($body['invite_id'] ?? 0);
    if ($inviteId <= 0) {
        json_error('Invalid invite ID.', 400);
    }

    $stmt = $pdo->prepare('UPDATE invites SET is_active = 0 WHERE id = :id');
    $stmt->execute([':id' => $inviteId]);

    log_activity($pdo, (int)$admin['id'], 'INVITE_REVOKED', "Admin revoked invite link #{$inviteId}.");
    json_response(['ok' => true]);
}

json_error('Unknown invites action.', 404);

