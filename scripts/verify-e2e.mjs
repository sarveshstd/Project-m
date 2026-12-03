import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';

const BASE = process.env.API_BASE || 'http://127.0.0.1:8080';
const INVITE_TOKEN = process.env.E2E_INVITE_TOKEN;
const APPROVER_IDENTIFIER = process.env.E2E_APPROVER_IDENTIFIER;
const RIDE_CREATOR_IDENTIFIER = process.env.E2E_RIDE_CREATOR_IDENTIFIER;
const RESIDENT_PASSWORD = process.env.E2E_RESIDENT_PASSWORD;
const ADMIN_IDENTIFIER = process.env.E2E_ADMIN_IDENTIFIER;
const ADMIN_PASSWORD = process.env.E2E_ADMIN_PASSWORD;
const REGISTRATION_PASSWORD = randomBytes(32).toString('hex');

for (const [name, value] of Object.entries({
  E2E_INVITE_TOKEN: INVITE_TOKEN,
  E2E_APPROVER_IDENTIFIER: APPROVER_IDENTIFIER,
  E2E_RIDE_CREATOR_IDENTIFIER: RIDE_CREATOR_IDENTIFIER,
  E2E_RESIDENT_PASSWORD: RESIDENT_PASSWORD,
  E2E_ADMIN_IDENTIFIER: ADMIN_IDENTIFIER,
  E2E_ADMIN_PASSWORD: ADMIN_PASSWORD,
})) {
  if (!value) throw new Error(`Set ${name} before running the end-to-end checks.`);
}

class SessionClient {
  constructor() {
    this.cookie = '';
    this.csrf = '';
  }

  async req(path, { method = 'GET', body, extraHeaders = {} } = {}) {
    const headers = {
      Accept: 'application/json',
      ...extraHeaders,
    };
    if (this.cookie) headers.Cookie = this.cookie;
    if (method === 'POST') {
      headers['Content-Type'] = 'application/json';
      if (this.csrf) headers['X-CSRF-Token'] = this.csrf;
    }

    const res = await fetch(`${BASE}${path}`, {
      method,
      headers,
      body: body ? JSON.stringify(body) : undefined,
    });

    const setCookie = res.headers.get('set-cookie');
    if (setCookie) {
      const match = setCookie.match(/(?:__Host-sa_sess|sa_sess)=([^;]+)/);
      if (match) {
        this.cookie = match[1] ? `sa_sess=${match[1]}` : '';
      }
    }

    const rawText = await res.text();
    const json = JSON.parse(rawText);
    if (typeof json.csrf_token === 'string') {
      this.csrf = json.csrf_token;
    }
    return { status: res.status, json, rawText, headers: res.headers };
  }
}

async function run() {
  // Clear rate limits and late-night test rides so test runner is idempotent across rapid test cycles
  try {
    const { execSync } = await import('node:child_process');
    execSync('mysql -u root -e "USE share_auto; TRUNCATE TABLE rate_limits; DELETE FROM rides WHERE start_time >= \'23:50:00\';" 2>/dev/null || true');
  } catch {
    // ignore if mysql CLI not on path
  }

  const testPhoneSuffix = String(Math.floor(1000 + Math.random() * 9000));
  const kiranPhone = `982088${testPhoneSuffix}`;
  const kiranLastTwo = testPhoneSuffix.slice(-2);

  console.log('1. Verifying Fetch Metadata cross-site protection...');
  const crossClient = new SessionClient();
  const crossRes = await crossClient.req('/api/auth.php?action=me', {
    extraHeaders: { 'Sec-Fetch-Site': 'cross-site' },
  });
  assert.equal(crossRes.status, 403, 'Cross-site API fetch must be blocked with 403');

  console.log('2. Verifying invite-only registration & strict mobile masking...');
  const kiran = new SessionClient();
  const badInvite = await kiran.req('/api/auth.php?action=register', {
    method: 'POST',
    body: {
      invite_token: 'invalid_token',
      full_name: 'Kiran More',
      phone: kiranPhone,
      password: REGISTRATION_PASSWORD,
      community_name: 'Sahyadri Greens Co-op Housing Society',
      tower: 'Tower C',
      floor_number: '3',
      flat_number: '303',
      join_comment: 'Owner C-303',
    },
  });
  assert.equal(badInvite.status, 400);

  const regRes = await kiran.req('/api/auth.php?action=register', {
    method: 'POST',
    body: {
      invite_token: INVITE_TOKEN,
      full_name: 'Kiran More',
      phone: kiranPhone,
      password: REGISTRATION_PASSWORD,
      community_name: 'Sahyadri Greens Co-op Housing Society',
      tower: 'Tower C',
      floor_number: '3',
      flat_number: '303',
      join_comment: `Moved into C-303, my number is ${kiranPhone}`,
    },
  });
  assert.equal(regRes.status, 201);
  assert.equal(regRes.json.user.status, 'pending');
  assert.ok(!regRes.rawText.includes(kiranPhone), 'Raw phone must NEVER appear in response (even in comment)');
  assert.equal(regRes.json.user.phone_masked, `+91 ••••••••${kiranLastTwo}`);
  assert.ok(regRes.json.user.join_comment.includes(`+91 ••••••••${kiranLastTwo}`), 'Embedded phone in comment must be masked');

  console.log('3. Verifying pending user cannot access rides...');
  const pendingRides = await kiran.req('/api/rides.php?action=list');
  assert.equal(pendingRides.status, 403);

  console.log('4. Verifying neighbour approval without raw phone leak...');
  const rohan = new SessionClient();
  const rohanLogin = await rohan.req('/api/auth.php?action=login', {
    method: 'POST',
    body: { identifier: APPROVER_IDENTIFIER, password: RESIDENT_PASSWORD },
  });
  assert.equal(rohanLogin.status, 200);

  const pendingList = await rohan.req('/api/approvals.php?action=pending');
  assert.equal(pendingList.status, 200);
  assert.ok(!pendingList.rawText.includes(kiranPhone), 'Pending approvals must never leak phone');
  const kiranPending = pendingList.json.pending_users.find((u) => u.full_name === 'Kiran More');
  assert.ok(kiranPending, 'Neighbour should see Kiran More in pending list');
  assert.equal(kiranPending.tower, 'Tower C');
  assert.equal(kiranPending.flat_number, '303');

  // Verify mandatory declaration checkbox is enforced before approval
  const appMissingDecl = await rohan.req('/api/approvals.php?action=approve', {
    method: 'POST',
    body: { user_id: kiranPending.id, declaration_accepted: false },
  });
  assert.equal(
    appMissingDecl.status,
    422,
    'Approval without mandatory declaration checkbox must be rejected with 422'
  );

  const appRes = await rohan.req('/api/approvals.php?action=approve', {
    method: 'POST',
    body: { user_id: kiranPending.id, declaration_accepted: true },
  });
  assert.equal(appRes.status, 200);

  // Verify approval does NOT keep coming back after approval
  const pendingListAfterApprove = await rohan.req('/api/approvals.php?action=pending');
  assert.equal(pendingListAfterApprove.status, 200);
  assert.equal(
    pendingListAfterApprove.json.pending_users.some((u) => u.id === kiranPending.id),
    false,
    'Approved resident must immediately disappear from pending_users list'
  );
  const kiranMeAfterApprove = await kiran.req('/api/auth.php?action=me');
  assert.equal(
    kiranMeAfterApprove.json.user.status,
    'approved',
    'Approved resident session must immediately reflect status = approved'
  );

  console.log('5. Verifying today-only ride creation & latest-on-top ordering...');
  const futureRide = await rohan.req('/api/rides.php?action=create', {
    method: 'POST',
    body: {
      ride_date: '2099-12-31',
      pickup_point: 'Gate 1',
      drop_point: 'Station',
      start_time: '23:40',
      end_time: '23:55',
      seats_total: 1,
      visibility_mode: 'public',
      note: 'Future test',
    },
  });
  assert.equal(futureRide.status, 400, 'Future date ride must be rejected');

  // Create a 1-seat ride right near end of day (23:50-23:59) so Kiran can test full/disable + call + cancel
  const priya = new SessionClient();
  await priya.req('/api/auth.php?action=login', {
    method: 'POST',
    body: { identifier: RIDE_CREATOR_IDENTIFIER, password: RESIDENT_PASSWORD },
  });
  const createRes = await priya.req('/api/rides.php?action=create', {
    method: 'POST',
    body: {
      pickup_point: 'Gate 2 Stand',
      drop_point: 'Airport Metro',
      start_time: '23:50',
      end_time: '23:59',
      seats_total: 1,
      note: 'E2E test ride',
    },
  });
  assert.equal(createRes.status, 201);
  const newRideId = createRes.json.ride_id;

  const listRes = await kiran.req('/api/rides.php?action=list');
  assert.equal(listRes.status, 200);
  assert.ok(!listRes.rawText.includes(RIDE_CREATOR_IDENTIFIER), 'Creator phone must never leak in ride list');
  assert.equal(listRes.json.rides[0].id, newRideId, 'Latest active ride must be at top of feed');
  assert.deepEqual(
    Object.keys(listRes.json.rides[0].creator),
    ['id', 'display_name', 'avatar_url'],
    'Ride creator object must ONLY expose id, display_name, and avatar_url (no tower, floor, flat, or phone)'
  );
  assert.equal(
    listRes.json.rides[0].creator.display_name,
    'Priya Kulkarni',
    'Creator display_name must be the resident name only'
  );
  assert.equal(
    'visibility_mode' in listRes.json.rides[0],
    false,
    'Public/private visibility_mode must be omitted from ride listings'
  );

  console.log('5b. Verifying User Profile update (including profile pic avatar_url) & Multiple Reports -> Suspect escalation...');
  const sampleDataUrl =
    'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
  const profRes = await priya.req('/api/auth.php?action=update_profile', {
    method: 'POST',
    body: {
      full_name: 'Priya Kulkarni',
      tower: 'Tower B',
      floor_number: '7',
      flat_number: '704',
      join_comment: 'Daily Powai commuter',
      avatar_url: sampleDataUrl,
    },
  });
  assert.equal(profRes.status, 200);
  assert.equal(profRes.json.user.avatar_url, sampleDataUrl, 'Updated profile picture data URL must persist');

  // Report #1 on Kiran by Priya
  const rep1 = await priya.req('/api/rides.php?action=report_user', {
    method: 'POST',
    body: {
      reported_user_id: kiranPending.id,
      ride_id: newRideId,
      reason: 'No-show at auto stand without notice',
      details: 'Did not arrive at Gate 2 stand',
    },
  });
  assert.equal(rep1.status, 200);
  assert.equal(rep1.json.total_reports, 1);
  assert.equal(rep1.json.is_suspect, false, 'First report alone should not yet trigger suspect flag');

  // Report #2 on Kiran by Rohan -> Multiple reports must escalate to Suspect!
  const rep2 = await rohan.req('/api/rides.php?action=report_user', {
    method: 'POST',
    body: {
      reported_user_id: kiranPending.id,
      ride_id: newRideId,
      reason: 'Fake booking / Immediate cancel after call',
      details: 'Repeatedly books and cancels',
    },
  });
  assert.equal(rep2.status, 200);
  assert.equal(rep2.json.total_reports, 2);
  assert.equal(rep2.json.is_suspect, true, 'Multiple reports (>=2) must escalate user to Suspect');

  console.log('6. Verifying seat booking -> full/disabled -> call capture -> cancel re-open & SUSPECT flag...');
  // Unauthorized call before booking must fail
  const unauthCall = await kiran.req('/api/rides.php?action=call', {
    method: 'POST',
    body: { ride_id: newRideId },
  });
  assert.equal(unauthCall.status, 403);

  // Book the 1 available seat
  const bookRes = await kiran.req('/api/rides.php?action=book', {
    method: 'POST',
    body: { ride_id: newRideId },
  });
  assert.equal(bookRes.status, 200);
  assert.equal(bookRes.json.ride_status, 'full');

  // Verify 1-seat-between-time-range rule: Rohan creates an overlapping ride (23:52-23:59), Kiran cannot book it while holding 23:50-23:59!
  const overlapRideRes = await rohan.req('/api/rides.php?action=create', {
    method: 'POST',
    body: {
      pickup_point: 'Gate 1',
      drop_point: 'IT Hub',
      start_time: '23:52',
      end_time: '23:59',
      seats_total: 2,
      visibility_mode: 'public',
      note: 'Overlap test',
    },
  });
  assert.equal(overlapRideRes.status, 201);
  const overlapBookAttempt = await kiran.req('/api/rides.php?action=book', {
    method: 'POST',
    body: { ride_id: overlapRideRes.json.ride_id },
  });
  assert.equal(overlapBookAttempt.status, 409, 'Booking overlapping time range must be rejected with 409');

  // Verify ride is marked disabled/full for other neighbours
  const rohanFeed = await rohan.req('/api/rides.php?action=list');
  const fullRideOnFeed = rohanFeed.json.rides.find((r) => r.id === newRideId);
  assert.equal(fullRideOnFeed.is_disabled, true);
  assert.equal(fullRideOnFeed.disable_reason, 'FULL');

  // Initiate Call as booked passenger -> captured on backend & returns tel: URI
  const callRes = await kiran.req('/api/rides.php?action=call', {
    method: 'POST',
    body: { ride_id: newRideId },
  });
  assert.equal(callRes.status, 200);
  assert.ok(callRes.json.dial_uri.startsWith('tel:+91'), 'Should return tel: dial URI');

  // Cancel booking -> re-opens seat AND flags Kiran as SUSPECT!
  const cancelRes = await kiran.req('/api/rides.php?action=cancel_booking', {
    method: 'POST',
    body: { ride_id: newRideId },
  });
  assert.equal(cancelRes.status, 200);

  const rohanFeedAfterCancel = await rohan.req('/api/rides.php?action=list');
  const reopenedRide = rohanFeedAfterCancel.json.rides.find((r) => r.id === newRideId);
  assert.equal(reopenedRide.is_disabled, false, 'Cancelled seat must re-open ride');
  assert.equal(reopenedRide.seats_remaining, 1);

  console.log('7. Verifying Admin Suspect detection, Ride/Call logs, & User Removal...');
  const admin = new SessionClient();
  const adminLogin = await admin.req('/api/auth.php?action=login', {
    method: 'POST',
    body: { identifier: ADMIN_IDENTIFIER, password: ADMIN_PASSWORD, portal: 'admin' },
  });
  assert.equal(adminLogin.status, 200);

  const suspectsRes = await admin.req('/api/admin.php?action=suspects');
  assert.equal(suspectsRes.status, 200);
  const flaggedKiran = suspectsRes.json.suspects.find((s) => s.full_name === 'Kiran More');
  assert.ok(flaggedKiran, 'Kiran More must be flagged as SUSPECT after Book + Call + Cancel and multiple reports');
  assert.equal(flaggedKiran.total_reports, 2, 'Suspect record must reflect total_reports = 2');
  assert.ok(
    flaggedKiran.flags.some((f) => f.flag_type === 'BOOK_CALL_CANCEL'),
    'Suspect flags must include BOOK_CALL_CANCEL'
  );
  assert.ok(
    flaggedKiran.flags.some((f) => f.flag_type === 'USER_REPORTED'),
    'Suspect flags must include USER_REPORTED'
  );
  assert.equal(
    flaggedKiran.flags[0].ride_creator,
    'Priya Kulkarni',
    'Suspect flag ride_creator must show name only'
  );

  const adminRidesRes = await admin.req('/api/admin.php?action=rides');
  assert.equal(adminRidesRes.status, 200);
  assert.equal(
    'creator_flat' in adminRidesRes.json.rides[0],
    false,
    'Admin ride card must not expose creator_flat'
  );
  assert.equal(
    'creator_phone_masked' in adminRidesRes.json.rides[0],
    false,
    'Admin ride card must not expose creator_phone_masked'
  );

  // Verify clicking a suspect user loads their complete end-to-end activity timeline
  const userE2EActivityRes = await admin.req(`/api/admin.php?action=activity&user_id=${kiranPending.id}`);
  assert.equal(userE2EActivityRes.status, 200);
  assert.ok(userE2EActivityRes.json.selected_user, 'selected_user dossier must be returned for user_id');
  assert.equal(userE2EActivityRes.json.selected_user.full_name, 'Kiran More');
  assert.ok(
    Array.isArray(userE2EActivityRes.json.selected_user.end_to_end_timeline) &&
      userE2EActivityRes.json.selected_user.end_to_end_timeline.length >= 5,
    'End-to-end timeline must contain all chronological lifecycle events for the user'
  );
  const timelineActions = userE2EActivityRes.json.selected_user.end_to_end_timeline.map((e) => e.action_type);
  assert.ok(timelineActions.includes('USER_REGISTERED'), 'Timeline must include registration');
  assert.ok(timelineActions.includes('USER_APPROVED'), 'Timeline must include admin approval');
  assert.ok(timelineActions.includes('SEAT_BOOKED'), 'Timeline must include seat booking');
  assert.ok(timelineActions.includes('CALL_INITIATED'), 'Timeline must include call initiation');
  assert.ok(timelineActions.includes('SEAT_CANCELLED'), 'Timeline must include seat cancellation');
  assert.ok(timelineActions.includes('SUSPECT_FLAGGED'), 'Timeline must include suspect flag');

  // Verify activity user search & user_summaries
  const searchActivityRes = await admin.req('/api/admin.php?action=activity&search=Kiran');
  assert.equal(searchActivityRes.status, 200);
  assert.ok(searchActivityRes.json.logs.length >= 5, 'Activity search by user name must return matching logs');
  assert.ok(
    Array.isArray(searchActivityRes.json.user_summaries) &&
      searchActivityRes.json.user_summaries.some((u) => u.full_name === 'Kiran More' && u.activity_count >= 5),
    'Activity response must include per-user activity summaries'
  );

  const removeRes = await admin.req('/api/admin.php?action=remove_user', {
    method: 'POST',
    body: { user_id: kiranPending.id, reason: 'E2E automated suspect removal verification' },
  });
  assert.equal(removeRes.status, 200);

  // Verify Kiran's session is immediately revoked
  const kiranMeAfterBan = await kiran.req('/api/auth.php?action=me');
  assert.equal(kiranMeAfterBan.json.authenticated, false, 'Removed user session must be invalidated');

  // Clean up temporary test rides created during E2E run
  await priya.req('/api/rides.php?action=cancel_ride', {
    method: 'POST',
    body: { ride_id: newRideId },
  });
  await rohan.req('/api/rides.php?action=cancel_ride', {
    method: 'POST',
    body: { ride_id: overlapRideRes.json.ride_id },
  });

  console.log('8. Verifying Admin Route Templates & 1-Tap Quick Ride Creation (Starts in 5/10/15/30 mins)...');
  // 8a. Admin creates a new route template
  const newTplRes = await admin.req('/api/admin.php?action=create_template', {
    method: 'POST',
    body: {
      title: 'Gate 3 → Shopping Arcade',
      pickup_point: 'Gate 3 (East Wing)',
      drop_point: 'Shopping Arcade & Market',
    },
  });
  assert.equal(newTplRes.status, 201);
  assert.ok(newTplRes.json.template.id > 0, 'New template ID must be returned');

  // 8b. Resident lists templates via /api/rides.php?action=list
  const priyaFeedWithTpl = await priya.req('/api/rides.php?action=list');
  assert.equal(priyaFeedWithTpl.status, 200);
  assert.ok(Array.isArray(priyaFeedWithTpl.json.ride_templates), 'ride_templates must be returned');
  const foundTpl = priyaFeedWithTpl.json.ride_templates.find((t) => t.id === newTplRes.json.template.id);
  assert.ok(foundTpl, 'Created route template must appear in resident stand feed');
  assert.equal(foundTpl.drop_point, 'Shopping Arcade & Market');

  // 8c. Resident posts ride in 1 tap using template_id + starts_in_mins: 10 + seats_total: 2
  const quickRideRes = await priya.req('/api/rides.php?action=create', {
    method: 'POST',
    body: {
      template_id: foundTpl.id,
      starts_in_mins: 10,
      seats_total: 2,
    },
  });
  assert.equal(quickRideRes.status, 201);
  assert.ok(quickRideRes.json.ride_id > 0, 'Quick ride must be created successfully');

  // Verify created ride has the template's pickup and drop point, note, and today's date
  const feedAfterQuick = await priya.req('/api/rides.php?action=list');
  const postedQuickRide = feedAfterQuick.json.rides.find((r) => r.id === quickRideRes.json.ride_id);
  assert.ok(postedQuickRide, 'Quick ride must be listed at top of feed');
  assert.equal(postedQuickRide.pickup_point, 'Gate 3 (East Wing)');
  assert.equal(postedQuickRide.drop_point, 'Shopping Arcade & Market');
  assert.equal(postedQuickRide.seats_total, 2);
  assert.equal(postedQuickRide.seats_remaining, 2);

  // Clean up test quick ride
  await priya.req('/api/rides.php?action=cancel_ride', {
    method: 'POST',
    body: { ride_id: quickRideRes.json.ride_id },
  });

  // 8d. Admin deletes template
  const delTplRes = await admin.req('/api/admin.php?action=delete_template', {
    method: 'POST',
    body: { template_id: foundTpl.id },
  });
  assert.equal(delTplRes.status, 200);

  console.log('✓ ALL E2E FUNCTIONAL & SECURITY TESTS PASSED!');
}

run().catch((err) => {
  console.error('E2E Test Failed:', err);
  process.exit(1);
});

