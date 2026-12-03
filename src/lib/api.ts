export interface PublicUser {
  id: number;
  role: 'admin' | 'resident';
  username: string | null;
  full_name: string;
  phone_masked: string;
  community_name: string;
  tower: string;
  floor_number: string;
  flat_number: string;
  join_comment: string | null;
  avatar_url?: string | null;
  status: 'pending' | 'approved' | 'rejected' | 'removed';
  created_at: string;
}

export interface MyRideBooking {
  booking_id: number;
  call_count: number;
  booked_at: string;
  start_time: string;
  end_time: string;
}

export interface RidePassenger {
  booking_id: number;
  user_id?: number;
  full_name: string;
  avatar_url?: string | null;
  booked_at: string;
}

export interface ShareRide {
  id: number;
  community_name: string;
  pickup_point: string;
  drop_point: string;
  ride_date: string;
  start_time: string;
  end_time: string;
  seats_total: number;
  seats_taken: number;
  seats_remaining: number;
  note: string | null;
  status: 'open' | 'full' | 'cancelled' | 'completed';
  is_disabled: boolean;
  disable_reason: 'FULL' | 'EXPIRED' | 'CANCELLED' | null;
  is_mine: boolean;
  my_booking: MyRideBooking | null;
  time_conflict_window: string | null;
  creator: {
    id?: number;
    display_name: string;
    avatar_url?: string | null;
  };
  passengers: RidePassenger[];
  created_at: string;
}

export interface PendingNeighbour {
  id: number;
  full_name: string;
  phone_masked: string;
  community_name: string;
  tower: string;
  floor_number: string;
  flat_number: string;
  join_comment: string | null;
  created_at: string;
}

export interface RideTemplate {
  id: number;
  community_name: string;
  title: string;
  pickup_point: string;
  drop_point: string;
  default_note?: string | null;
  sort_order: number;
  is_active?: boolean;
  created_at?: string;
}

export interface InviteRecord {
  id: number;
  invite_token: string;
  community_name: string;
  label: string | null;
  max_uses: number | null;
  uses_count: number;
  expires_at: string | null;
  is_active: boolean;
  created_at?: string;
  created_by_name?: string;
}

export interface SuspectFlagDetail {
  id: number;
  ride_id: number | null;
  booking_id: number | null;
  flag_type: 'BOOK_CALL_CANCEL' | 'REPEATED_CANCEL' | 'EXCESSIVE_CALLS' | 'USER_REPORTED' | 'ADMIN_MANUAL';
  severity: 'high' | 'medium';
  details: string;
  status: 'open' | 'dismissed' | 'actioned_removed';
  ride_summary: string | null;
  ride_creator: string | null;
  created_at: string;
}

export interface SuspectUserRecord {
  id: number;
  full_name: string;
  phone_masked: string;
  community_name: string;
  tower: string;
  floor_number: string;
  flat_number: string;
  avatar_url?: string | null;
  status: string;
  suspect_score: number;
  suspect_reason: string | null;
  suspect_flagged_at: string | null;
  total_bookings: number;
  total_cancellations: number;
  total_calls_made: number;
  total_reports?: number;
  approved_by_summary: string;
  flags: SuspectFlagDetail[];
}

export interface AdminMetrics {
  open_rides_today: number;
  full_rides_today: number;
  total_rides_today: number;
  active_bookings_today: number;
  calls_today: number;
  pending_approvals: number;
  approved_residents: number;
  suspect_users: number;
  removed_users: number;
}

export interface AdminUserRow {
  id: number;
  full_name: string;
  phone_masked: string;
  community_name: string;
  tower: string;
  floor_number: string;
  flat_number: string;
  join_comment: string | null;
  avatar_url?: string | null;
  status: 'pending' | 'approved' | 'rejected' | 'removed';
  is_suspect: boolean;
  suspect_score: number;
  suspect_reason: string | null;
  removed_reason: string | null;
  total_bookings: number;
  total_cancellations: number;
  total_calls_made: number;
  total_reports?: number;
  approved_by_summary: string | null;
  created_at: string;
}

export interface AdminRideRecord {
  id: number;
  community_name: string;
  pickup_point: string;
  drop_point: string;
  ride_date: string;
  start_time: string;
  end_time: string;
  seats_total: number;
  seats_taken: number;
  note: string | null;
  status: string;
  creator_name: string;
  created_at: string;
  bookings: Array<{
    id: number;
    passenger_id: number;
    passenger_name: string;
    passenger_phone_masked: string;
    passenger_flat: string;
    passenger_is_suspect: boolean;
    status: string;
    call_count: number;
    booked_at: string;
    cancelled_at: string | null;
  }>;
  calls: Array<{
    id: number;
    caller_name: string;
    caller_flat: string;
    caller_phone_masked: string;
    receiver_name: string;
    ip_address: string;
    created_at: string;
  }>;
}

export interface ActivityLogRow {
  id: number;
  actor_user_id: number | null;
  target_user_id: number | null;
  action_type: string;
  description: string;
  ride_id: number | null;
  ip_address: string;
  created_at: string;
  actor_name: string;
  actor_badge: string | null;
  actor_phone_masked: string | null;
  actor_is_suspect: boolean;
  target_name?: string | null;
  target_badge?: string | null;
  target_phone_masked?: string | null;
  target_is_suspect?: boolean;
}

export interface ActivityUserSummary {
  id: number;
  role: string;
  full_name: string;
  phone_masked: string;
  community_name: string;
  tower: string;
  floor_number: string;
  flat_number: string;
  avatar_url?: string | null;
  badge: string;
  status: string;
  is_suspect: boolean;
  suspect_score: number;
  total_bookings: number;
  total_cancellations: number;
  total_calls_made: number;
  total_reports?: number;
  activity_count: number;
  last_activity_at: string;
}

export interface SelectedUserEndToEndProfile {
  id: number;
  role: string;
  full_name: string;
  phone_masked: string;
  community_name: string;
  tower: string;
  floor_number: string;
  flat_number: string;
  join_comment: string | null;
  avatar_url?: string | null;
  status: string;
  is_suspect: boolean;
  suspect_score: number;
  suspect_reason: string | null;
  suspect_flagged_at: string | null;
  removed_at: string | null;
  removed_reason: string | null;
  total_rides_posted: number;
  total_bookings: number;
  total_cancellations: number;
  total_calls_made: number;
  total_calls_received: number;
  total_reports?: number;
  invite_label: string | null;
  approved_by_summary: string;
  approved_at: string | null;
  created_at: string;
  flags: SuspectFlagDetail[];
  end_to_end_timeline: ActivityLogRow[];
}

let inMemoryCsrfToken: string | null = null;

export function setCsrfToken(token: string | null): void {
  inMemoryCsrfToken = token;
}

export function getCsrfToken(): string | null {
  return inMemoryCsrfToken;
}

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

function resolveApiEndpoint(endpoint: string): string {
  if (!endpoint.startsWith('/api/')) return endpoint;
  const envBase = (process.env.NEXT_PUBLIC_BASE_PATH || '').replace(/\/+$/, '');
  if (envBase) {
    return `${envBase}${endpoint}`;
  }
  if (typeof window !== 'undefined' && window.location.pathname.startsWith('/shareauto')) {
    return `/shareauto${endpoint}`;
  }
  return endpoint;
}

async function apiRequest<T>(
  endpoint: string,
  options: { method?: 'GET' | 'POST'; body?: Record<string, unknown> } = {}
): Promise<T> {
  const method = options.method ?? 'GET';
  const headers: Record<string, string> = {
    Accept: 'application/json',
  };

  if (method === 'POST') {
    headers['Content-Type'] = 'application/json';
    if (inMemoryCsrfToken) {
      headers['X-CSRF-Token'] = inMemoryCsrfToken;
    }
  }

  const res = await fetch(resolveApiEndpoint(endpoint), {
    method,
    headers,
    credentials: 'same-origin',
    cache: 'no-store',
    body: options.body ? JSON.stringify(options.body) : undefined,
  });

  let data: Record<string, unknown> = {};
  try {
    data = (await res.json()) as Record<string, unknown>;
  } catch {
    throw new ApiError('Unexpected response from server.', res.status);
  }

  if (!res.ok || data.ok === false) {
    const errMsg = typeof data.error === 'string' ? data.error : 'Request failed.';
    throw new ApiError(errMsg, res.status);
  }

  if (typeof data.csrf_token === 'string') {
    inMemoryCsrfToken = data.csrf_token;
  }

  return data as T;
}

export const api = {
  me: () =>
    apiRequest<{
      ok: boolean;
      authenticated: boolean;
      user: PublicUser | null;
      csrf_token: string | null;
      pending_approvals_count?: number;
      suspect_users_count?: number;
      server_date: string;
      server_time: string;
    }>('/api/auth.php?action=me'),

  login: (identifier: string, password: string, portal: 'resident' | 'admin' | 'any' = 'any') =>
    apiRequest<{
      ok: boolean;
      user: PublicUser;
      csrf_token: string;
      server_date: string;
      server_time: string;
    }>('/api/auth.php?action=login', {
      method: 'POST',
      body: { identifier, password, portal },
    }),

  register: (payload: {
    invite_token: string;
    full_name: string;
    phone: string;
    password: string;
    community_name: string;
    tower: string;
    floor_number: string;
    flat_number: string;
    join_comment: string;
    website?: string;
  }) =>
    apiRequest<{
      ok: boolean;
      message: string;
      user: PublicUser;
      csrf_token: string;
    }>('/api/auth.php?action=register', {
      method: 'POST',
      body: payload,
    }),

  logout: async () => {
    await apiRequest<{ ok: boolean }>('/api/auth.php?action=logout', { method: 'POST', body: {} });
    inMemoryCsrfToken = null;
  },

  changePassword: (current_password: string, new_password: string) =>
    apiRequest<{ ok: boolean; message: string }>('/api/auth.php?action=change_password', {
      method: 'POST',
      body: { current_password, new_password },
    }),

  updateProfile: (payload: {
    full_name: string;
    tower: string;
    floor_number: string;
    flat_number: string;
    join_comment: string;
    avatar_url?: string | null;
  }) =>
    apiRequest<{ ok: boolean; message: string; user: PublicUser }>(
      '/api/auth.php?action=update_profile',
      {
        method: 'POST',
        body: payload,
      }
    ),

  reportUser: (payload: {
    reported_user_id: number;
    ride_id?: number | null;
    reason: string;
    details?: string;
  }) =>
    apiRequest<{ ok: boolean; message: string; total_reports: number; is_suspect: boolean }>(
      '/api/rides.php?action=report_user',
      {
        method: 'POST',
        body: payload,
      }
    ),

  validateInvite: (token: string) =>
    apiRequest<{
      ok: boolean;
      invite: {
        community_name: string;
        label: string | null;
        inviter_name: string;
        expires_at: string | null;
      };
    }>(`/api/invites.php?action=validate&token=${encodeURIComponent(token)}`),

  listRides: () =>
    apiRequest<{
      ok: boolean;
      today: string;
      server_time: string;
      rides: ShareRide[];
      my_active_bookings: MyRideBooking[];
      ride_templates?: RideTemplate[];
    }>('/api/rides.php?action=list'),

  createRide: (payload: {
    template_id?: number | null;
    pickup_point?: string;
    drop_point?: string;
    starts_in_mins?: number | null;
    start_time?: string;
    end_time?: string;
    seats_total: number;
    note?: string;
  }) =>
    apiRequest<{ ok: boolean; message: string; ride_id: number }>('/api/rides.php?action=create', {
      method: 'POST',
      body: payload as Record<string, unknown>,
    }),

  bookSeat: (ride_id: number) =>
    apiRequest<{ ok: boolean; message: string; booking_id: number; ride_status: string }>(
      '/api/rides.php?action=book',
      { method: 'POST', body: { ride_id } }
    ),

  cancelSeat: (ride_id: number) =>
    apiRequest<{ ok: boolean; message: string }>('/api/rides.php?action=cancel_booking', {
      method: 'POST',
      body: { ride_id },
    }),

  cancelRide: (ride_id: number) =>
    apiRequest<{ ok: boolean; message: string }>('/api/rides.php?action=cancel_ride', {
      method: 'POST',
      body: { ride_id },
    }),

  initiateCall: (ride_id: number) =>
    apiRequest<{ ok: boolean; dial_uri: string; masked_target: string; logged: boolean }>(
      '/api/rides.php?action=call',
      { method: 'POST', body: { ride_id } }
    ),

  listPendingApprovals: () =>
    apiRequest<{ ok: boolean; pending_users: PendingNeighbour[] }>('/api/approvals.php?action=pending'),

  approveNeighbour: (user_id: number, declaration_accepted: boolean = true) =>
    apiRequest<{ ok: boolean; message: string }>('/api/approvals.php?action=approve', {
      method: 'POST',
      body: { user_id, declaration_accepted },
    }),

  rejectPending: (user_id: number) =>
    apiRequest<{ ok: boolean; message: string }>('/api/approvals.php?action=reject', {
      method: 'POST',
      body: { user_id },
    }),

  // Admin Portal APIs
  adminDashboard: () =>
    apiRequest<{ ok: boolean; metrics: AdminMetrics }>('/api/admin.php?action=dashboard'),

  adminListInvites: () =>
    apiRequest<{ ok: boolean; invites: InviteRecord[] }>('/api/invites.php?action=list'),

  adminCreateInvite: (payload: {
    community_name: string;
    label: string;
    expires_in_days: number;
    max_uses: number | '';
  }) =>
    apiRequest<{ ok: boolean; invite: InviteRecord }>('/api/invites.php?action=create', {
      method: 'POST',
      body: payload,
    }),

  adminRevokeInvite: (invite_id: number) =>
    apiRequest<{ ok: boolean }>('/api/invites.php?action=revoke', {
      method: 'POST',
      body: { invite_id },
    }),

  adminSuspects: () =>
    apiRequest<{ ok: boolean; suspects: SuspectUserRecord[] }>('/api/admin.php?action=suspects'),

  adminRemoveUser: (user_id: number, reason: string) =>
    apiRequest<{ ok: boolean; message: string }>('/api/admin.php?action=remove_user', {
      method: 'POST',
      body: { user_id, reason },
    }),

  adminClearSuspect: (user_id: number) =>
    apiRequest<{ ok: boolean; message: string }>('/api/admin.php?action=clear_suspect', {
      method: 'POST',
      body: { user_id },
    }),

  adminRestoreUser: (user_id: number) =>
    apiRequest<{ ok: boolean; message: string }>('/api/admin.php?action=restore_user', {
      method: 'POST',
      body: { user_id },
    }),

  adminUsers: (status: string = 'all') =>
    apiRequest<{ ok: boolean; users: AdminUserRow[] }>(
      `/api/admin.php?action=users&status=${encodeURIComponent(status)}`
    ),

  adminRides: (date: string) =>
    apiRequest<{ ok: boolean; date: string; rides: AdminRideRecord[] }>(
      `/api/admin.php?action=rides&date=${encodeURIComponent(date)}`
    ),

  adminActivity: (
    type: string = 'all',
    options?: { user_id?: number | null; search?: string }
  ) => {
    const params = new URLSearchParams({ action: 'activity', type });
    if (options?.user_id && options.user_id > 0) {
      params.set('user_id', String(options.user_id));
    }
    if (options?.search && options.search.trim() !== '') {
      params.set('search', options.search.trim());
    }
    return apiRequest<{
      ok: boolean;
      logs: ActivityLogRow[];
      selected_user: SelectedUserEndToEndProfile | null;
      user_summaries: ActivityUserSummary[];
    }>(`/api/admin.php?${params.toString()}`);
  },

  adminListTemplates: () =>
    apiRequest<{ ok: boolean; templates: RideTemplate[] }>('/api/admin.php?action=templates'),

  adminCreateTemplate: (payload: {
    community_name?: string;
    title?: string;
    pickup_point: string;
    drop_point: string;
  }) =>
    apiRequest<{ ok: boolean; message: string; template: RideTemplate }>(
      '/api/admin.php?action=create_template',
      {
        method: 'POST',
        body: payload as Record<string, unknown>,
      }
    ),

  adminDeleteTemplate: (template_id: number) =>
    apiRequest<{ ok: boolean; message: string }>('/api/admin.php?action=delete_template', {
      method: 'POST',
      body: { template_id },
    }),
};

