'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  ShieldAlert,
  Share2,
  Users,
  CarFront,
  Activity,
  LayoutDashboard,
  Copy,
  Check,
  LogOut,
  RefreshCw,
  UserX,
  UserCheck,
  PhoneCall,
  Eye,
  EyeOff,
  AlertTriangle,
  ArrowLeft,
  RotateCcw,
  Trash2,
  Clock,
  User,
  Building2,
  MapPin,
  ArrowRight,
  Armchair,
  Search,
  X,
  Flag,
  Plus,
} from 'lucide-react';
import {
  ActivityLogRow,
  ActivityUserSummary,
  AdminMetrics,
  AdminRideRecord,
  AdminUserRow,
  api,
  InviteRecord,
  PublicUser,
  RideTemplate,
  SelectedUserEndToEndProfile,
  setCsrfToken,
  SuspectUserRecord,
} from '@/lib/api';
import {
  AutoLogo,
  AutoLineLoader,
  formatStandDayHeader,
  formatTime12h,
  formatTimestampShort,
} from '@/components/AutoLogo';
import { ModalDialog } from '@/components/ModalDialog';
import { ThemeSwitcher } from '@/components/ThemeSwitcher';

type AdminTab = 'overview' | 'suspects' | 'invites' | 'templates' | 'residents' | 'rides' | 'activity';

function formatFlagLabel(flagType: string): string {
  switch (flagType) {
    case 'BOOK_CALL_CANCEL':
      return 'Book → Call → Cancel';
    case 'USER_REPORTED':
      return 'Community Report';
    case 'REPEATED_CANCEL':
      return 'Repeated Cancels';
    case 'EXCESSIVE_CALLS':
      return 'Excessive Calls';
    default:
      return flagType.replace(/_/g, ' ');
  }
}

function formatActionLabel(actionType: string): string {
  switch (actionType) {
    case 'SUSPECT_FLAGGED':
      return 'Suspect';
    case 'USER_REPORTED':
      return 'Reported';
    case 'CALL_INITIATED':
      return 'Call';
    case 'SEAT_BOOKED':
      return 'Booked';
    case 'SEAT_CANCELLED':
      return 'Cancelled';
    case 'RIDE_CREATED':
      return 'Ride Posted';
    case 'RIDE_CANCELLED':
      return 'Ride Cancelled';
    case 'USER_REGISTERED':
      return 'Joined';
    case 'USER_APPROVED':
      return 'Approved';
    case 'USER_REMOVED':
      return 'Removed';
    case 'PROFILE_UPDATED':
      return 'Profile';
    case 'LOGIN_SUCCESS':
      return 'Sign In';
    case 'LOGIN_FAILED':
      return 'Failed Login';
    default:
      return actionType.replace(/_/g, ' ');
  }
}

export default function AdminPortalPage() {
  const [booting, setBooting] = useState(true);
  const [adminUser, setAdminUser] = useState<PublicUser | null>(null);
  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [toast, setToast] = useState<{ tone: 'success' | 'error' | 'info'; text: string } | null>(
    null
  );

  // Admin Login Form
  const [loginId, setLoginId] = useState('admin');
  const [loginPwd, setLoginPwd] = useState('');
  const [showPwd, setShowPwd] = useState(false);
  const [loginBusy, setLoginBusy] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);

  // Admin Data States
  const [loadingData, setLoadingData] = useState(false);
  const [metrics, setMetrics] = useState<AdminMetrics | null>(null);
  const [suspects, setSuspects] = useState<SuspectUserRecord[]>([]);
  const [invites, setInvites] = useState<InviteRecord[]>([]);
  const [residents, setResidents] = useState<AdminUserRow[]>([]);
  const [residentFilter, setResidentFilter] = useState<string>('all');
  const [ridesDate, setRidesDate] = useState<string>('');
  const [adminRides, setAdminRides] = useState<AdminRideRecord[]>([]);
  const [activityLogs, setActivityLogs] = useState<ActivityLogRow[]>([]);
  const [activityFilter, setActivityFilter] = useState<string>('all');
  const [activityUserId, setActivityUserId] = useState<number | null>(null);
  const [activitySearch, setActivitySearch] = useState<string>('');
  const [activityViewMode, setActivityViewMode] = useState<'stream' | 'by_user'>('stream');
  const [selectedUserProfile, setSelectedUserProfile] =
    useState<SelectedUserEndToEndProfile | null>(null);
  const [activityUserSummaries, setActivityUserSummaries] = useState<ActivityUserSummary[]>([]);

  // Create Invite Form
  const [invCommunity, setInvCommunity] = useState('');
  const [invLabel, setInvLabel] = useState('WhatsApp Society Group Invite');
  const [invDays, setInvDays] = useState<number>(30);
  const [invMaxUses, setInvMaxUses] = useState<string>('');
  const [creatingInvite, setCreatingInvite] = useState(false);
  const [copiedToken, setCopiedToken] = useState<string | null>(null);

  // Route Templates
  const [templates, setTemplates] = useState<RideTemplate[]>([]);
  const [tplTitle, setTplTitle] = useState('');
  const [tplPickup, setTplPickup] = useState('Main Gate 1 Auto Stand');
  const [tplDrop, setTplDrop] = useState('');
  const [creatingTemplate, setCreatingTemplate] = useState(false);

  // Remove User Destructive Modal
  const [removeTarget, setRemoveTarget] = useState<{ id: number; name: string; flat: string } | null>(
    null
  );
  const [removeReason, setRemoveReason] = useState(
    'Removed by Admin due to suspicious Book + Call + Cancel activity.'
  );
  const [removingBusy, setRemovingBusy] = useState(false);

  // Approve Pending Resident Modal with Mandatory Declaration Checkbox
  const [approveTarget, setApproveTarget] = useState<AdminUserRow | null>(null);
  const [approveDeclarationChecked, setApproveDeclarationChecked] = useState(false);
  const [approvingBusy, setApprovingBusy] = useState(false);

  const notify = useCallback((tone: 'success' | 'error' | 'info', text: string) => {
    setToast({ tone, text });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 4500);
    return () => clearTimeout(t);
  }, [toast]);

  const buildInviteUrl = (token: string): string => {
    const basePath =
      typeof window !== 'undefined' && window.location.pathname.startsWith('/shareauto')
        ? '/shareauto'
        : (process.env.NEXT_PUBLIC_BASE_PATH || '').replace(/\/+$/, '');
    if (typeof window === 'undefined') return `${basePath}/join/?token=${token}`;
    return `${window.location.origin}${basePath}/join/?token=${encodeURIComponent(token)}`;
  };

  const buildInviteMessage = (community: string, token: string): string => {
    const url = buildInviteUrl(token);
    return `Namaste! Join our official ${community} M-ShareAuto community portal to coordinate daily auto rides safely with verified neighbours:\n${url}`;
  };

  const refreshAdminAll = useCallback(
    async (
      dateOverride?: string,
      resStatusOverride?: string,
      actTypeOverride?: string,
      actUserOverride?: number | null,
      actSearchOverride?: string
    ) => {
      setLoadingData(true);
      try {
        const targetDate = dateOverride ?? (ridesDate || new Date().toISOString().slice(0, 10));
        const effectiveUserId =
          actUserOverride !== undefined ? actUserOverride : activityUserId;
        const effectiveSearch =
          actSearchOverride !== undefined ? actSearchOverride : activitySearch;

        const [dashRes, suspRes, invRes, usersRes, ridesRes, actRes, tplRes] = await Promise.all([
          api.adminDashboard(),
          api.adminSuspects(),
          api.adminListInvites(),
          api.adminUsers(resStatusOverride ?? residentFilter),
          api.adminRides(targetDate),
          api.adminActivity(actTypeOverride ?? activityFilter, {
            user_id: effectiveUserId,
            search: effectiveSearch,
          }),
          api.adminListTemplates(),
        ]);
        setMetrics(dashRes.metrics);
        setSuspects(suspRes.suspects);
        setInvites(invRes.invites);
        setResidents(usersRes.users);
        setAdminRides(ridesRes.rides);
        if (!ridesDate) setRidesDate(ridesRes.date);
        setActivityLogs(actRes.logs);
        setSelectedUserProfile(actRes.selected_user ?? null);
        setActivityUserSummaries(actRes.user_summaries ?? []);
        setTemplates(tplRes.templates);
      } catch (err) {
        notify('error', err instanceof Error ? err.message : 'Failed to refresh admin data.');
      } finally {
        setLoadingData(false);
      }
    },
    [ridesDate, residentFilter, activityFilter, activityUserId, activitySearch, notify]
  );

  const openUserEndToEndActivity = useCallback(
    async (userId: number) => {
      setActivityUserId(userId);
      setActivityFilter('all');
      setActivityViewMode('stream');
      setActiveTab('activity');
      setLoadingData(true);
      try {
        const actRes = await api.adminActivity('all', {
          user_id: userId,
          search: activitySearch,
        });
        setActivityLogs(actRes.logs);
        setSelectedUserProfile(actRes.selected_user ?? null);
        setActivityUserSummaries(actRes.user_summaries ?? []);
      } catch (err) {
        notify('error', err instanceof Error ? err.message : 'Failed to load user activity.');
      } finally {
        setLoadingData(false);
      }
    },
    [activitySearch, notify]
  );

  useEffect(() => {
    (async () => {
      try {
        const res = await api.me();
        setRidesDate(res.server_date);
        if (res.authenticated && res.user && res.user.role === 'admin') {
          setCsrfToken(res.csrf_token);
          setAdminUser(res.user);
          setInvCommunity(res.user.community_name);
          await refreshAdminAll(res.server_date, 'all', 'all');
        }
      } catch {
        // Not authenticated as admin
      } finally {
        setBooting(false);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleAdminLogin = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setLoginError(null);
    setLoginBusy(true);
    try {
      const res = await api.login(loginId.trim(), loginPwd.trim(), 'admin');
      setCsrfToken(res.csrf_token);
      setAdminUser(res.user);
      setInvCommunity(res.user.community_name);
      setRidesDate(res.server_date);
      setLoginPwd('');
      await refreshAdminAll(res.server_date, residentFilter, activityFilter);
      notify('success', 'Signed in to Admin Portal.');
    } catch (err) {
      setLoginError(err instanceof Error ? err.message : 'Admin authentication failed.');
    } finally {
      setLoginBusy(false);
    }
  };

  const handleLogout = async () => {
    try {
      await api.logout();
    } catch {
      // ignore
    }
    setAdminUser(null);
  };

  const handleCreateInvite = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setCreatingInvite(true);
    try {
      const parsedMax = invMaxUses.trim() === '' ? '' : parseInt(invMaxUses, 10);
      const res = await api.adminCreateInvite({
        community_name: invCommunity,
        label: invLabel,
        expires_in_days: invDays,
        max_uses: Number.isNaN(parsedMax as number) ? '' : parsedMax,
      });
      notify('success', 'New shareable invite link created.');
      setInvites((prev) => [res.invite, ...prev]);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Could not create invite.');
    } finally {
      setCreatingInvite(false);
    }
  };

  const handleCopyInvite = async (token: string) => {
    const url = buildInviteUrl(token);
    try {
      await navigator.clipboard.writeText(url);
      setCopiedToken(token);
      setTimeout(() => setCopiedToken(null), 2500);
      notify('success', 'Invite link copied.');
    } catch {
      notify('info', url);
    }
  };

  const handleNativeShare = async (community: string, token: string) => {
    const url = buildInviteUrl(token);
    const text = buildInviteMessage(community, token);
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: `${community} — M-ShareAuto Invite`,
          text,
          url,
        });
        return;
      } catch {
        // User cancelled share sheet
      }
    }
    await handleCopyInvite(token);
  };

  const handleRevokeInvite = async (inviteId: number) => {
    try {
      await api.adminRevokeInvite(inviteId);
      notify('info', 'Invite link revoked.');
      await refreshAdminAll();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Could not revoke invite.');
    }
  };

  const handleCreateTemplate = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setCreatingTemplate(true);
    try {
      const res = await api.adminCreateTemplate({
        title: tplTitle.trim() || undefined,
        pickup_point: tplPickup.trim(),
        drop_point: tplDrop.trim(),
      });
      notify('success', res.message);
      setTemplates((prev) => [...prev, res.template]);
      setTplTitle('');
      setTplDrop('');
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Could not create template.');
    } finally {
      setCreatingTemplate(false);
    }
  };

  const handleDeleteTemplate = async (templateId: number) => {
    try {
      const res = await api.adminDeleteTemplate(templateId);
      notify('info', res.message);
      setTemplates((prev) => prev.filter((t) => t.id !== templateId));
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Could not delete template.');
    }
  };

  const handleConfirmRemoveUser = async () => {
    if (!removeTarget) return;
    setRemovingBusy(true);
    try {
      const res = await api.adminRemoveUser(removeTarget.id, removeReason);
      setRemoveTarget(null);
      notify('success', res.message);
      await refreshAdminAll();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to remove resident.');
    } finally {
      setRemovingBusy(false);
    }
  };

  const handleClearSuspect = async (userId: number) => {
    try {
      const res = await api.adminClearSuspect(userId);
      notify('success', res.message);
      await refreshAdminAll();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to clear flag.');
    }
  };

  const handleRestoreUser = async (userId: number) => {
    try {
      const res = await api.adminRestoreUser(userId);
      notify('success', res.message);
      await refreshAdminAll();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to restore resident.');
    }
  };

  const openApprovePendingModal = (target: AdminUserRow) => {
    setApproveDeclarationChecked(false);
    setApproveTarget(target);
  };

  const executeConfirmedApprovePending = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!approveTarget || !approveDeclarationChecked) return;
    const targetId = approveTarget.id;
    setApprovingBusy(true);
    try {
      const res = await api.approveNeighbour(targetId, true);
      setResidents((prev) =>
        prev.map((r) => (r.id === targetId ? { ...r, status: 'approved' } : r))
      );
      setMetrics((prev) =>
        prev
          ? {
              ...prev,
              pending_approvals: Math.max(0, prev.pending_approvals - 1),
              approved_residents: prev.approved_residents + 1,
            }
          : prev
      );
      setApproveTarget(null);
      setApproveDeclarationChecked(false);
      notify('success', res.message);
      await refreshAdminAll();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Approval failed.');
    } finally {
      setApprovingBusy(false);
    }
  };

  const handleRejectPending = async (userId: number) => {
    try {
      const res = await api.rejectPending(userId);
      setResidents((prev) =>
        prev.map((r) => (r.id === userId ? { ...r, status: 'rejected' } : r))
      );
      notify('info', res.message);
      await refreshAdminAll();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Decline failed.');
    }
  };

  if (booting) {
    return (
      <main id="main-content" className="min-h-dvh flex flex-col items-center justify-center bg-slate-50 text-slate-800">
        <AutoLineLoader label="Loading M-ShareAuto Admin…" />
      </main>
    );
  }

  // =========================================================================
  // ADMIN SIGN-IN VIEW (MINIMAL SOFT LIGHT THEME)
  // =========================================================================
  if (!adminUser) {
    return (
      <div className="min-h-dvh flex flex-col bg-slate-50 text-slate-800">
        <div className="auto-stripe" aria-hidden="true" />
        <header className="bg-white border-b border-slate-200">
          <div className="max-w-5xl w-full mx-auto px-4 py-3 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <AutoLogo className="w-8 h-8" />
              <div>
                <span className="font-bold text-base text-slate-900 block leading-tight">
                  M-ShareAuto Admin
                </span>
                <span className="text-xs text-slate-500">Community Security & Monitoring</span>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <ThemeSwitcher />
              <Link
                href="/"
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
                Resident Stand
              </Link>
            </div>
          </div>
        </header>

        <main id="main-content" className="flex-1 flex items-center justify-center px-4 py-8">
          <div className="max-w-sm w-full rounded-2xl border border-slate-200 bg-white text-slate-900 shadow-sm overflow-hidden">
            <div className="border-b border-slate-100 px-6 py-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <AutoLogo className="w-7 h-7 shrink-0" />
                  <span className="text-sm font-extrabold tracking-tight text-slate-900">
                    M-ShareAuto
                  </span>
                </div>
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 border border-amber-200 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800">
                  Committee Access
                </span>
              </div>
              <h1 className="mt-2.5 text-lg font-bold text-slate-900">M-ShareAuto Admin Sign In</h1>
              <p className="text-xs text-slate-500 mt-0.5">
                Share invites, approve residents, monitor rides, and review flagged accounts.
              </p>
            </div>

            <form method="post" action="/api/auth.php?action=login" onSubmit={handleAdminLogin} className="p-6 space-y-4">
              {loginError && (
                <div
                  role="alert"
                  className="rounded-xl border border-rose-200 bg-rose-50/70 p-3 text-xs font-medium text-rose-800 flex items-start gap-2"
                >
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" aria-hidden="true" />
                  <span>{loginError}</span>
                </div>
              )}

              <div className="form-field">
                <label htmlFor="admin-id" className="block text-xs font-semibold text-slate-700 mb-1">
                  Admin Username or Mobile
                </label>
                <input
                  id="admin-id"
                  name="identifier"
                  type="text"
                  required
                  autoComplete="username"
                  spellCheck={false}
                  autoCorrect="off"
                  autoCapitalize="off"
                  value={loginId}
                  onChange={(e) => setLoginId(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm text-slate-900"
                />
              </div>

              <div className="form-field">
                <div className="flex items-center justify-between mb-1">
                  <label htmlFor="admin-pwd" className="text-xs font-semibold text-slate-700">
                    Admin Password
                  </label>
                  <button
                    type="button"
                    aria-pressed={showPwd}
                    onClick={() => setShowPwd((v) => !v)}
                    className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-800 cursor-pointer"
                  >
                    {showPwd ? <EyeOff className="w-3.5 h-3.5" aria-hidden="true" /> : <Eye className="w-3.5 h-3.5" aria-hidden="true" />}
                    {showPwd ? 'Hide' : 'Show'}
                  </button>
                </div>
                <input
                  id="admin-pwd"
                  name="password"
                  type={showPwd ? 'text' : 'password'}
                  required
                  autoComplete="current-password"
                  value={loginPwd}
                  onChange={(e) => setLoginPwd(e.target.value)}
                  placeholder="Enter Admin password"
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm text-slate-900"
                />
              </div>

              <button
                type="submit"
                disabled={loginBusy}
                className="tap-target w-full rounded-xl bg-slate-800 px-4 py-2.5 text-xs font-semibold text-white hover:bg-slate-700 cursor-pointer"
              >
                {loginBusy ? 'Authenticating…' : 'Enter Admin Portal'}
              </button>

            </form>
          </div>
        </main>
      </div>
    );
  }

  const activeSuspectsCount = suspects.filter((s) => s.status !== 'removed').length;

  // =========================================================================
  // AUTHENTICATED ADMIN PORTAL (SOFT MINIMAL PALETTE & COMPACT CARDS)
  // =========================================================================
  return (
    <div className="min-h-dvh flex flex-col bg-slate-50">
      <div className="auto-stripe" aria-hidden="true" />

      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 py-2.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <AutoLogo className="w-8 h-8 shrink-0" />
            <div className="min-w-0">
              <span className="font-bold text-sm sm:text-base text-slate-900 block truncate">
                M-ShareAuto Admin
              </span>
              <span className="text-[11px] text-slate-500 block truncate">
                {adminUser.community_name}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <ThemeSwitcher />
            <Link
              href="/"
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Resident Stand
            </Link>
            <button
              type="button"
              onClick={() => void refreshAdminAll()}
              disabled={loadingData}
              aria-label="Refresh admin portal"
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 inline-flex items-center gap-1 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingData ? 'animate-spin' : ''}`} aria-hidden="true" />
              <span className="hidden sm:inline">Refresh</span>
            </button>
            <button
              type="button"
              onClick={handleLogout}
              aria-label="Sign out of Admin"
              className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
            >
              <LogOut className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Clean Admin Section Tabs */}
        <nav aria-label="Admin sections" className="border-t border-slate-100 bg-white overflow-x-auto">
          <div className="max-w-7xl mx-auto px-4 py-1.5 flex items-center gap-1 min-w-max">
            {(
              [
                { id: 'overview', label: 'Overview', icon: LayoutDashboard },
                { id: 'suspects', label: 'Suspects', icon: ShieldAlert, badge: activeSuspectsCount, alert: true },
                { id: 'invites', label: 'Invites', icon: Share2 },
                { id: 'templates', label: 'Templates', icon: MapPin, badge: templates.length },
                { id: 'residents', label: 'Residents', icon: Users, badge: metrics?.pending_approvals ?? 0 },
                { id: 'rides', label: 'Rides & Calls', icon: CarFront },
                { id: 'activity', label: 'Activity Log', icon: Activity },
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              const selected = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  aria-current={selected ? 'page' : undefined}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                    selected
                      ? 'bg-slate-800 text-white'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  <Icon
                    className={`w-3.5 h-3.5 shrink-0 ${selected ? 'text-amber-300' : ''}`}
                    aria-hidden="true"
                  />
                  <span>{tab.label}</span>
                  {'badge' in tab && tab.badge > 0 && (
                    <span
                      className={`rounded-full px-1.5 py-0.2 text-[10px] font-bold ${
                        'alert' in tab && tab.alert
                          ? 'bg-rose-100 text-rose-800'
                          : 'bg-amber-200 text-slate-900'
                      }`}
                    >
                      {tab.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </nav>
      </header>

      <main id="main-content" className="flex-1 max-w-7xl w-full mx-auto px-4 py-5 space-y-5">
        <div aria-live="polite">
          {toast && (
            <div
              className={`rounded-xl border px-3.5 py-2.5 text-xs font-semibold flex items-center justify-between gap-3 ${
                toast.tone === 'error'
                  ? 'border-rose-200 bg-rose-50/80 text-rose-900'
                  : 'border-slate-200 bg-white text-slate-800 shadow-2xs'
              }`}
            >
              <span>{toast.text}</span>
              <button type="button" onClick={() => setToast(null)} className="text-xs underline font-semibold cursor-pointer">
                Close
              </button>
            </div>
          )}
        </div>

        {/* SOFT SUSPECT NOTICE BANNER */}
        {activeSuspectsCount > 0 && activeTab !== 'suspects' && (
          <div
            role="region"
            aria-label="Suspect user alert"
            className="rounded-xl border border-rose-200/90 bg-rose-50/60 px-4 py-3 flex flex-wrap items-center justify-between gap-3"
          >
            <div className="flex items-center gap-2.5">
              <ShieldAlert className="w-4 h-4 text-rose-600 shrink-0" aria-hidden="true" />
              <p className="text-xs font-medium text-rose-900">
                <strong>{activeSuspectsCount} resident account{activeSuspectsCount > 1 ? 's' : ''}</strong> flagged for Book → Call → Cancel pattern.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setActiveTab('suspects')}
              className="rounded-lg border border-rose-200 bg-white px-3 py-1 text-xs font-semibold text-rose-800 hover:bg-rose-50 cursor-pointer"
            >
              Review Suspects →
            </button>
          </div>
        )}

        {/* =================================================================
            TAB 1: OVERVIEW DASHBOARD (COMPACT METRIC PILLS)
           ================================================================= */}
        {activeTab === 'overview' && metrics && (
          <section className="space-y-4">
            <h1 className="text-base sm:text-lg font-bold text-slate-900">Operations Snapshot</h1>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {[
                { label: 'Open Rides', value: metrics.open_rides_today },
                { label: 'Full Rides', value: metrics.full_rides_today },
                { label: 'Active Bookings', value: metrics.active_bookings_today },
                { label: 'Calls Logged', value: metrics.calls_today },
                { label: 'Suspect Flags', value: metrics.suspect_users, softAlert: metrics.suspect_users > 0 },
                { label: 'Pending Approvals', value: metrics.pending_approvals },
                { label: 'Approved Residents', value: metrics.approved_residents },
                { label: 'Removed Users', value: metrics.removed_users },
              ].map((card) => (
                <div
                  key={card.label}
                  className={`rounded-xl border px-3.5 py-2.5 ${
                    card.softAlert
                      ? 'border-rose-200 bg-rose-50/40 text-rose-900'
                      : 'border-slate-200 bg-white text-slate-900'
                  }`}
                >
                  <p className="text-[11px] font-medium text-slate-500">
                    {card.label}
                  </p>
                  <p className="mt-1 text-xl font-bold font-mono">{card.value}</p>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-2.5">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-bold text-slate-900">Quick Invite Sharing</h2>
                  <button
                    type="button"
                    onClick={() => setActiveTab('invites')}
                    className="text-xs font-semibold text-slate-600 hover:text-slate-900 underline cursor-pointer"
                  >
                    All Links →
                  </button>
                </div>
                {invites[0] && (
                  <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 space-y-2">
                    <p className="text-xs font-mono text-slate-700 break-all">
                      {buildInviteUrl(invites[0].invite_token)}
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={() => void handleCopyInvite(invites[0].invite_token)}
                        className="inline-flex items-center gap-1 rounded-lg bg-slate-800 px-2.5 py-1 text-xs font-medium text-white hover:bg-slate-700 cursor-pointer"
                      >
                        <Copy className="w-3 h-3" aria-hidden="true" />
                        Copy
                      </button>
                      <a
                        href={`https://wa.me/?text=${encodeURIComponent(
                          buildInviteMessage(invites[0].community_name, invites[0].invite_token)
                        )}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 rounded-lg border border-teal-200 bg-teal-50/70 px-2.5 py-1 text-xs font-semibold text-teal-800 hover:bg-teal-100/70"
                      >
                        WhatsApp
                      </a>
                      <button
                        type="button"
                        onClick={() =>
                          void handleNativeShare(invites[0].community_name, invites[0].invite_token)
                        }
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                      >
                        <Share2 className="w-3 h-3" aria-hidden="true" />
                        Share
                      </button>
                    </div>
                  </div>
                )}
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-2.5">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-bold text-slate-900">Recent Audit Events</h2>
                  <button
                    type="button"
                    onClick={() => setActiveTab('activity')}
                    className="text-xs font-semibold text-slate-600 hover:text-slate-900 underline cursor-pointer"
                  >
                    Full Log →
                  </button>
                </div>
                <ul className="space-y-1 text-xs">
                  {activityLogs.slice(0, 5).map((lg) => (
                    <li
                      key={lg.id}
                      className="rounded-lg border border-slate-100 bg-slate-50/70 px-2.5 py-1.5 flex items-center justify-between gap-2"
                    >
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="inline-block rounded bg-slate-200/80 px-1.5 py-0.2 font-mono text-[10px] font-semibold text-slate-700 shrink-0">
                          {formatActionLabel(lg.action_type)}
                        </span>
                        <span className="text-slate-700 truncate" title={lg.description}>
                          {lg.description}
                        </span>
                      </div>
                      <span className="text-[10px] font-mono text-slate-400 shrink-0">
                        {formatTimestampShort(lg.created_at)}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </section>
        )}

        {/* =================================================================
            TAB 2: SUSPECT USERS MONITOR (CLEAN COMPACT ICON CARDS)
           ================================================================= */}
        {activeTab === 'suspects' && (
          <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h1 className="text-base sm:text-lg font-bold text-slate-900">
                Suspect Monitor ({suspects.length})
              </h1>
              <span className="text-xs text-slate-500">
                Tap a name to view their timeline.
              </span>
            </div>

            {suspects.length === 0 ? (
              <div className="rounded-xl border border-slate-200 bg-white p-6 text-center">
                <p className="text-sm font-semibold text-slate-800">No Suspect Accounts Flagged</p>
                <p className="text-xs text-slate-500 mt-0.5">
                  All community bookings, calls, and reports look normal.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                {suspects.map((s) => {
                  const isRemoved = s.status === 'removed';
                  const initial = (s.full_name || 'R').charAt(0).toUpperCase();
                  return (
                    <article
                      key={s.id}
                      className={`rounded-xl border bg-white p-3 space-y-2 transition-colors ${
                        isRemoved
                          ? 'border-slate-200 opacity-70'
                          : 'border-rose-200/90 hover:border-rose-300 shadow-2xs'
                      }`}
                    >
                      {/* Compact Header: Avatar + Name + Flat Pill + Score */}
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          {s.avatar_url ? (
                            <img
                              src={s.avatar_url}
                              alt={s.full_name}
                              className="w-7 h-7 rounded-full object-cover border border-slate-200 shrink-0"
                            />
                          ) : (
                            <span className="w-7 h-7 rounded-full bg-rose-50 border border-rose-200 text-rose-800 text-xs font-bold inline-flex items-center justify-center shrink-0">
                              {initial}
                            </span>
                          )}
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <button
                                type="button"
                                onClick={() => void openUserEndToEndActivity(s.id)}
                                aria-label={`View end-to-end activity for ${s.full_name}`}
                                className="text-sm font-bold text-slate-900 hover:text-amber-800 underline decoration-slate-300 underline-offset-2 truncate cursor-pointer text-left"
                              >
                                {s.full_name}
                              </button>
                              <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] font-medium text-slate-600">
                                {s.tower} • {s.flat_number}
                              </span>
                            </div>
                            <span className="font-mono text-[10px] text-slate-400 block">
                              {s.phone_masked}
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          <span className="rounded-full bg-rose-50 border border-rose-200 px-2 py-0.5 text-[11px] font-bold text-rose-800">
                            Score {s.suspect_score}
                          </span>
                          {isRemoved && (
                            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold uppercase text-slate-600">
                              Removed
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Compact Icon Metrics Strip */}
                      <div className="grid grid-cols-4 gap-1.5 text-center rounded-lg bg-slate-50 border border-slate-100 px-2 py-1.5 text-[11px]">
                        <div>
                          <span className="text-slate-400 block text-[10px]">Booked</span>
                          <strong className="font-mono text-slate-800">{s.total_bookings}</strong>
                        </div>
                        <div>
                          <span className="text-slate-400 block text-[10px]">Calls</span>
                          <strong className="font-mono text-amber-800">{s.total_calls_made}</strong>
                        </div>
                        <div>
                          <span className="text-slate-400 block text-[10px]">Cancelled</span>
                          <strong className="font-mono text-rose-700">{s.total_cancellations}</strong>
                        </div>
                        <div>
                          <span className="text-slate-400 block text-[10px]">Reports</span>
                          <strong className="font-mono text-rose-800">{s.total_reports ?? 0}</strong>
                        </div>
                      </div>

                      {/* Concise Single-Line Flag Pills (Max 3 shown cleanly) */}
                      {s.flags.length > 0 && (
                        <div className="space-y-1">
                          {s.flags.slice(0, 3).map((f) => (
                            <div
                              key={f.id}
                              className="flex items-center justify-between gap-2 rounded-lg bg-rose-50/40 border border-rose-100 px-2.5 py-1 text-[11px]"
                              title={f.details}
                            >
                              <div className="flex items-center gap-1.5 min-w-0">
                                <span className="font-semibold text-rose-900 shrink-0">
                                  {formatFlagLabel(f.flag_type)}
                                </span>
                                <span className="text-slate-600 truncate">
                                  {f.ride_summary || f.details}
                                </span>
                              </div>
                              <span className="font-mono text-[10px] text-slate-400 shrink-0">
                                {formatTimestampShort(f.created_at)}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}

                      {/* Compact Action Footer */}
                      <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-100">
                        <button
                          type="button"
                          onClick={() => void openUserEndToEndActivity(s.id)}
                          aria-label={`View end-to-end activity log for ${s.full_name}`}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
                        >
                          <Activity className="w-3.5 h-3.5 text-amber-600" aria-hidden="true" />
                          <span>Timeline →</span>
                        </button>

                        <div className="flex items-center gap-1.5">
                          {!isRemoved ? (
                            <>
                              <button
                                type="button"
                                onClick={() => void handleClearSuspect(s.id)}
                                className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50 cursor-pointer"
                              >
                                Dismiss
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setRemoveTarget({
                                    id: s.id,
                                    name: s.full_name,
                                    flat: `${s.tower}, Flat ${s.flat_number}`,
                                  })
                                }
                                className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-semibold text-rose-800 hover:bg-rose-100 cursor-pointer"
                              >
                                <UserX className="w-3.5 h-3.5" aria-hidden="true" />
                                Remove
                              </button>
                            </>
                          ) : (
                            <button
                              type="button"
                              onClick={() => void handleRestoreUser(s.id)}
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                            >
                              <RotateCcw className="w-3 h-3" aria-hidden="true" />
                              Reinstate
                            </button>
                          )}
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {/* =================================================================
            TAB 3: INVITE GENERATOR & MULTI-MEDIUM SHARE HUB
           ================================================================= */}
        {activeTab === 'invites' && (
          <section className="space-y-4">
            <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
              <div>
                <h1 className="text-base font-bold text-slate-900">
                  Create & Share Community Invite Link
                </h1>
                <p className="text-xs text-slate-500">
                  Generate an invite link and share through WhatsApp, SMS, Email, Telegram, or native share.
                </p>
              </div>

              <form onSubmit={handleCreateInvite} className="grid grid-cols-1 sm:grid-cols-4 gap-2.5 items-end">
                <div className="form-field">
                  <label htmlFor="inv-comm" className="block text-xs font-semibold text-slate-700 mb-1">
                    Community Name
                  </label>
                  <input
                    id="inv-comm"
                    type="text"
                    required
                    value={invCommunity}
                    onChange={(e) => setInvCommunity(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-1.5 text-sm"
                  />
                </div>

                <div className="form-field">
                  <label htmlFor="inv-label" className="block text-xs font-semibold text-slate-700 mb-1">
                    Channel / Note
                  </label>
                  <input
                    id="inv-label"
                    type="text"
                    value={invLabel}
                    onChange={(e) => setInvLabel(e.target.value)}
                    placeholder="e.g. Tower A Group"
                    className="w-full rounded-xl border border-slate-300 px-3 py-1.5 text-sm"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div className="form-field">
                    <label htmlFor="inv-days" className="block text-xs font-semibold text-slate-700 mb-1">
                      Days
                    </label>
                    <input
                      id="inv-days"
                      type="number"
                      min={1}
                      max={365}
                      value={invDays}
                      onChange={(e) => setInvDays(Number(e.target.value))}
                      className="w-full rounded-xl border border-slate-300 px-2.5 py-1.5 text-sm font-mono"
                    />
                  </div>
                  <div className="form-field">
                    <label htmlFor="inv-max" className="block text-xs font-semibold text-slate-700 mb-1">
                      Max Uses
                    </label>
                    <input
                      id="inv-max"
                      type="number"
                      min={1}
                      placeholder="∞"
                      value={invMaxUses}
                      onChange={(e) => setInvMaxUses(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 px-2.5 py-1.5 text-sm font-mono"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={creatingInvite}
                  className="tap-target rounded-xl bg-slate-800 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-700 cursor-pointer"
                >
                  {creatingInvite ? 'Generating…' : '+ Generate Link'}
                </button>
              </form>
            </div>

            <div
              tabIndex={0}
              role="region"
              aria-labelledby="invites-table-caption"
              className="responsive-table-region"
            >
              <table className="responsive-data-table">
                <caption id="invites-table-caption" className="visually-hidden">
                  Community invite links and sharing options
                </caption>
                <thead>
                  <tr>
                    <th scope="col">Community & Label</th>
                    <th scope="col">Invite URL</th>
                    <th scope="col">Uses</th>
                    <th scope="col">Share Mediums</th>
                    <th scope="col">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {invites.map((inv) => {
                    const fullUrl = buildInviteUrl(inv.invite_token);
                    const msg = buildInviteMessage(inv.community_name, inv.invite_token);
                    return (
                      <tr key={inv.id}>
                        <th scope="row">
                          <span className="block">{inv.community_name}</span>
                          <span className="text-xs font-normal text-slate-500">
                            {inv.label || 'General'} • {inv.is_active ? 'Active' : 'Revoked'}
                          </span>
                        </th>
                        <td data-label="Invite URL">
                          <code className="text-xs bg-slate-100 px-2 py-0.5 rounded break-all block max-w-xs text-slate-700">
                            {fullUrl}
                          </code>
                        </td>
                        <td data-label="Uses" className="font-mono font-semibold text-slate-700">
                          {inv.uses_count} / {inv.max_uses ?? '∞'}
                        </td>
                        <td data-label="Share">
                          {inv.is_active ? (
                            <div className="flex flex-wrap gap-1">
                              <button
                                type="button"
                                onClick={() => void handleCopyInvite(inv.invite_token)}
                                className="inline-flex items-center gap-1 rounded-md bg-slate-800 px-2 py-1 text-xs font-medium text-white cursor-pointer"
                              >
                                {copiedToken === inv.invite_token ? (
                                  <Check className="w-3 h-3" aria-hidden="true" />
                                ) : (
                                  <Copy className="w-3 h-3" aria-hidden="true" />
                                )}
                                Copy
                              </button>
                              <a
                                href={`https://wa.me/?text=${encodeURIComponent(msg)}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="rounded-md border border-teal-200 bg-teal-50/70 px-2 py-1 text-xs font-medium text-teal-800"
                              >
                                WhatsApp
                              </a>
                              <a
                                href={`https://t.me/share/url?url=${encodeURIComponent(fullUrl)}&text=${encodeURIComponent(
                                  `Join our official ${inv.community_name} M-AutoShare portal:`
                                )}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="rounded-md border border-sky-200 bg-sky-50/70 px-2 py-1 text-xs font-medium text-sky-800"
                              >
                                Telegram
                              </a>
                              <a
                                href={`sms:?&body=${encodeURIComponent(msg)}`}
                                className="rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-xs font-medium text-slate-700"
                              >
                                SMS
                              </a>
                              <a
                                href={`mailto:?subject=${encodeURIComponent(
                                  `Invite to ${inv.community_name} M-AutoShare`
                                )}&body=${encodeURIComponent(msg)}`}
                                className="rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-xs font-medium text-slate-700"
                              >
                                Email
                              </a>
                              <button
                                type="button"
                                onClick={() =>
                                  void handleNativeShare(inv.community_name, inv.invite_token)
                                }
                                className="rounded-md border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-slate-700 cursor-pointer"
                              >
                                More…
                              </button>
                            </div>
                          ) : (
                            <span className="text-xs text-slate-400">Revoked</span>
                          )}
                        </td>
                        <td data-label="Action">
                          {inv.is_active && (
                            <button
                              type="button"
                              onClick={() => void handleRevokeInvite(inv.id)}
                              className="inline-flex items-center gap-1 rounded-md border border-rose-200 bg-rose-50/50 px-2 py-1 text-xs font-medium text-rose-700 hover:bg-rose-100/60 cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" aria-hidden="true" />
                              Revoke
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {/* =================================================================
            TAB 3B: RIDE ROUTE TEMPLATES (ZERO-TYPING 1-TAP RESIDENT RIDE START)
           ================================================================= */}
        {activeTab === 'templates' && (
          <section className="space-y-4">
            <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
              <div>
                <h1 className="text-base font-bold text-slate-900">
                  Ride Route Templates
                </h1>
                <p className="text-xs text-slate-500">
                  Pre-configured routes allow residents to post an auto ride in 1 tap without typing pickup and destination.
                </p>
              </div>

              <form onSubmit={handleCreateTemplate} className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div className="form-field">
                    <label htmlFor="tpl-drop" className="block text-xs font-semibold text-slate-700 mb-1">
                      Destination (To) <span aria-hidden="true" className="text-rose-500">*</span>
                    </label>
                    <input
                      id="tpl-drop"
                      name="drop_point"
                      type="text"
                      required
                      maxLength={140}
                      value={tplDrop}
                      onChange={(e) => setTplDrop(e.target.value)}
                      placeholder="e.g. Local Railway Station"
                      className="w-full rounded-xl border border-slate-300 px-3 py-1.5 text-sm"
                    />
                  </div>

                  <div className="form-field">
                    <label htmlFor="tpl-pickup" className="block text-xs font-semibold text-slate-700 mb-1">
                      Pickup Point (From) <span aria-hidden="true" className="text-rose-500">*</span>
                    </label>
                    <input
                      id="tpl-pickup"
                      name="pickup_point"
                      type="text"
                      required
                      maxLength={140}
                      value={tplPickup}
                      onChange={(e) => setTplPickup(e.target.value)}
                      placeholder="e.g. Main Gate 1 Auto Stand"
                      className="w-full rounded-xl border border-slate-300 px-3 py-1.5 text-sm"
                    />
                  </div>

                  <div className="form-field">
                    <label htmlFor="tpl-title" className="block text-xs font-semibold text-slate-700 mb-1">
                      Display Title <span className="text-slate-400 font-normal">(Optional)</span>
                    </label>
                    <input
                      id="tpl-title"
                      name="title"
                      type="text"
                      maxLength={120}
                      value={tplTitle}
                      onChange={(e) => setTplTitle(e.target.value)}
                      placeholder="e.g. Gate 1 → Railway Station"
                      className="w-full rounded-xl border border-slate-300 px-3 py-1.5 text-sm"
                    />
                  </div>
                </div>

                <div className="flex justify-end pt-1">
                  <button
                    type="submit"
                    disabled={creatingTemplate || !tplPickup.trim() || !tplDrop.trim()}
                    className="tap-target rounded-xl bg-slate-800 px-5 py-2 text-xs font-semibold text-white hover:bg-slate-700 disabled:opacity-50 cursor-pointer inline-flex items-center gap-1.5"
                  >
                    <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{creatingTemplate ? 'Adding…' : 'Add Route Template'}</span>
                  </button>
                </div>
              </form>
            </div>

            {templates.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-300 bg-white p-6 text-center text-xs text-slate-500">
                No route templates created yet. Add one above to let residents post rides with 1 tap!
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {templates.map((tpl) => (
                  <article
                    key={tpl.id}
                    className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-2 flex flex-col justify-between"
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-start justify-between gap-2">
                        <h2 className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                          <MapPin className="w-3.5 h-3.5 text-amber-600 shrink-0" aria-hidden="true" />
                          <span>{tpl.title}</span>
                        </h2>
                        <button
                          type="button"
                          onClick={() => void handleDeleteTemplate(tpl.id)}
                          aria-label={`Delete template ${tpl.title}`}
                          className="rounded-md border border-rose-200 bg-rose-50/60 p-1 text-rose-700 hover:bg-rose-100 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      </div>

                      <div className="rounded-lg bg-slate-50 border border-slate-100 p-2 text-xs text-slate-600 space-y-0.5">
                        <div className="flex items-center gap-1.5">
                          <span className="text-[10px] font-bold text-amber-700 uppercase tracking-wide">To:</span>
                          <span className="font-bold text-slate-900">{tpl.drop_point}</span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-wide">From:</span>
                          <span className="font-medium text-slate-700">{tpl.pickup_point}</span>
                        </div>
                      </div>
                    </div>

                    <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-400">
                      <span>Available on resident Post Ride screen</span>
                      <span className="font-mono text-[10px]">#{tpl.id}</span>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>
        )}

        {/* =================================================================
            TAB 4: APPROVALS & RESIDENTS DIRECTORY
           ================================================================= */}
        {activeTab === 'residents' && (
          <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h1 className="text-base sm:text-lg font-bold text-slate-900">
                  Approvals & Residents
                </h1>
                <p className="text-xs text-slate-500">
                  Mobile numbers remain masked ({`+91 ••••••••XX`}).
                </p>
              </div>

              <div className="flex flex-wrap gap-1" role="group" aria-label="Filter residents by status">
                {['all', 'pending', 'approved', 'removed'].map((st) => (
                  <button
                    key={st}
                    type="button"
                    aria-pressed={residentFilter === st}
                    onClick={() => {
                      setResidentFilter(st);
                      void refreshAdminAll(undefined, st, undefined);
                    }}
                    className={`rounded-lg px-2.5 py-1 text-xs font-semibold capitalize border cursor-pointer ${
                      residentFilter === st
                        ? 'bg-slate-800 text-white border-slate-800'
                        : 'bg-white text-slate-600 border-slate-200'
                    }`}
                  >
                    {st}
                  </button>
                ))}
              </div>
            </div>

            <div
              tabIndex={0}
              role="region"
              aria-labelledby="residents-table-caption"
              className="responsive-table-region"
            >
              <table className="responsive-data-table">
                <caption id="residents-table-caption" className="visually-hidden">
                  Gated community residents and membership status
                </caption>
                <thead>
                  <tr>
                    <th scope="col">Resident</th>
                    <th scope="col">Residence</th>
                    <th scope="col">Comment / Approved By</th>
                    <th scope="col">Activity</th>
                    <th scope="col">Status</th>
                    <th scope="col">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {residents.map((u) => (
                    <tr key={u.id}>
                      <th scope="row">
                        <button
                          type="button"
                          onClick={() => void openUserEndToEndActivity(u.id)}
                          aria-label={`View end-to-end activity for ${u.full_name}`}
                          className="font-bold text-slate-900 hover:text-amber-800 underline decoration-slate-300 underline-offset-2 block cursor-pointer text-left"
                        >
                          {u.full_name}
                        </button>
                        <span className="font-mono text-[11px] font-normal text-slate-400">
                          {u.phone_masked}
                        </span>
                      </th>
                      <td data-label="Residence">
                        <span className="font-medium text-slate-800 block">
                          {u.tower} • Flr {u.floor_number} • Flat {u.flat_number}
                        </span>
                        <span className="text-[11px] text-slate-400">{u.community_name}</span>
                      </td>
                      <td data-label="Comment / Approved By" className="max-w-xs text-xs">
                        {u.join_comment && <p className="text-slate-600">“{u.join_comment}”</p>}
                        {u.approved_by_summary && (
                          <p className="text-teal-800 font-medium mt-0.5">
                            By: {u.approved_by_summary}
                          </p>
                        )}
                      </td>
                      <td data-label="Activity" className="font-mono text-xs text-slate-600">
                        B:{u.total_bookings} • C:{u.total_calls_made} • X:{u.total_cancellations}
                      </td>
                      <td data-label="Status">
                        <div className="flex flex-wrap gap-1">
                          <span
                            className={`rounded-full px-2 py-0.5 text-[11px] font-medium capitalize ${
                              u.status === 'approved'
                                ? 'bg-teal-50 text-teal-800 border border-teal-200/60'
                                : u.status === 'pending'
                                ? 'bg-amber-50 text-amber-800 border border-amber-200/70'
                                : 'bg-slate-100 text-slate-600'
                            }`}
                          >
                            {u.status}
                          </span>
                          {u.is_suspect && u.status !== 'removed' && (
                            <span className="rounded-full bg-rose-50 border border-rose-200 px-2 py-0.5 text-[11px] font-semibold text-rose-800">
                              Suspect
                            </span>
                          )}
                        </div>
                      </td>
                      <td data-label="Action">
                        <div className="flex flex-wrap gap-1">
                          <button
                            type="button"
                            onClick={() => void openUserEndToEndActivity(u.id)}
                            aria-label={`View activity for ${u.full_name}`}
                            className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
                          >
                            <Activity className="w-3 h-3 text-amber-600" aria-hidden="true" />
                            Activity
                          </button>
                          {u.status === 'pending' && (
                            <>
                              <button
                                type="button"
                                onClick={() => openApprovePendingModal(u)}
                                className="inline-flex items-center gap-1 rounded-md bg-slate-800 px-2 py-1 text-xs font-medium text-white cursor-pointer"
                              >
                                <UserCheck className="w-3 h-3 text-amber-300" aria-hidden="true" />
                                Approve
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleRejectPending(u.id)}
                                className="rounded-md border border-rose-200 bg-rose-50/50 px-2 py-1 text-xs font-medium text-rose-700 cursor-pointer"
                              >
                                Decline
                              </button>
                            </>
                          )}
                          {u.status === 'approved' && (
                            <button
                              type="button"
                              onClick={() =>
                                setRemoveTarget({
                                  id: u.id,
                                  name: u.full_name,
                                  flat: `${u.tower}, Flat ${u.flat_number}`,
                                })
                              }
                              className="inline-flex items-center gap-1 rounded-md border border-rose-200 bg-rose-50/50 px-2 py-1 text-xs font-medium text-rose-700 hover:bg-rose-100/60 cursor-pointer"
                            >
                              <UserX className="w-3 h-3" aria-hidden="true" />
                              Remove
                            </button>
                          )}
                          {u.status === 'removed' && (
                            <button
                              type="button"
                              onClick={() => void handleRestoreUser(u.id)}
                              className="rounded-md border border-slate-300 bg-white px-2 py-1 text-xs font-medium text-slate-700 cursor-pointer"
                            >
                              Reinstate
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {/* =================================================================
            TAB 5: RIDES & CAPTURED CALL LOGS (COMPACT ICON CARDS, NAME-ONLY CREATOR)
           ================================================================= */}
        {activeTab === 'rides' && (
          <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h1 className="text-base sm:text-lg font-bold text-slate-900">
                  Rides & Safety Call Logs
                </h1>
                <p className="text-xs text-slate-500">
                  Ride poster is shown by name only. Bookings and call events are logged below.
                </p>
              </div>

              <div className="flex items-center gap-2">
                <label htmlFor="admin-ride-date" className="text-xs font-semibold text-slate-600">
                  Date:
                </label>
                <input
                  id="admin-ride-date"
                  type="date"
                  value={ridesDate}
                  onChange={(e) => {
                    setRidesDate(e.target.value);
                    void refreshAdminAll(e.target.value, undefined, undefined);
                  }}
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-mono text-slate-800"
                />
              </div>
            </div>

            {adminRides.length === 0 ? (
              <div className="rounded-xl border border-slate-200 bg-white p-6 text-center text-xs text-slate-500">
                No Share Auto rides recorded on {ridesDate}.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {adminRides.map((r) => (
                  <article
                    key={r.id}
                    className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-2.5 shadow-2xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 min-w-0 text-xs">
                        <span className="font-mono text-[11px] bg-slate-100 text-slate-600 font-semibold px-1.5 py-0.5 rounded">
                          #{r.id}
                        </span>
                        <MapPin className="w-3.5 h-3.5 text-amber-500 shrink-0" aria-hidden="true" />
                        <span className="truncate text-slate-600">{r.pickup_point}</span>
                        <ArrowRight className="w-3 h-3 text-slate-400 shrink-0" aria-hidden="true" />
                        <span className="truncate font-semibold text-slate-900">{r.drop_point}</span>
                      </div>

                      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium capitalize text-slate-600 shrink-0">
                        {r.status}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                      <span className="inline-flex items-center gap-1 font-medium text-slate-700">
                        <Clock className="w-3.5 h-3.5 text-amber-500" aria-hidden="true" />
                        {formatTime12h(r.start_time)}–{formatTime12h(r.end_time)}
                      </span>
                      <span className="inline-flex items-center gap-1 text-slate-700 font-medium">
                        <User className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                        {r.creator_name}
                      </span>
                      <span className="inline-flex items-center gap-1 font-mono text-[11px]">
                        <Armchair className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                        {r.seats_taken}/{r.seats_total}
                      </span>
                    </div>

                    {(r.bookings.length > 0 || r.calls.length > 0) && (
                      <div className="pt-2 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]">
                        <div className="rounded-lg bg-slate-50 p-2 space-y-1">
                          <p className="font-semibold text-slate-600">
                            Bookings ({r.bookings.length})
                          </p>
                          {r.bookings.map((b) => (
                            <div key={b.id} className="flex items-center justify-between text-slate-600">
                              <span className="truncate">{b.passenger_name}</span>
                              <span className={b.status === 'cancelled' ? 'text-rose-700' : 'text-teal-700'}>
                                {b.status}
                              </span>
                            </div>
                          ))}
                        </div>

                        <div className="rounded-lg bg-amber-50/40 border border-amber-100 p-2 space-y-1">
                          <p className="font-semibold text-amber-900 flex items-center gap-1">
                            <PhoneCall className="w-3 h-3 text-amber-600" aria-hidden="true" />
                            Calls ({r.calls.length})
                          </p>
                          {r.calls.map((c) => (
                            <div key={c.id} className="text-slate-600 truncate">
                              {c.caller_name} → {c.receiver_name} ({formatTimestampShort(c.created_at)})
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </article>
                ))}
              </div>
            )}
          </section>
        )}

        {/* =================================================================
            TAB 6: USER ACTIVITY & SECURITY AUDIT STREAM (COMPACT & SCANNABLE)
           ================================================================= */}
        {activeTab === 'activity' && (
          <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h1 className="text-base sm:text-lg font-bold text-slate-900">
                Activity Log
              </h1>

              <div
                className="flex items-center gap-1 rounded-xl border border-slate-200 bg-white p-1"
                role="group"
                aria-label="Activity display mode"
              >
                <button
                  type="button"
                  aria-pressed={activityViewMode === 'stream'}
                  onClick={() => setActivityViewMode('stream')}
                  className={`rounded-lg px-2.5 py-1 text-xs font-semibold cursor-pointer transition-colors ${
                    activityViewMode === 'stream'
                      ? 'bg-slate-800 text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Stream
                </button>
                <button
                  type="button"
                  aria-pressed={activityViewMode === 'by_user'}
                  onClick={() => setActivityViewMode('by_user')}
                  className={`rounded-lg px-2.5 py-1 text-xs font-semibold cursor-pointer transition-colors ${
                    activityViewMode === 'by_user'
                      ? 'bg-slate-800 text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  By User ({activityUserSummaries.length})
                </button>
              </div>
            </div>

            {/* Compact Search & Filter Bar */}
            <form
              method="get"
              action="/api/admin.php"
              onSubmit={(e) => {
                e.preventDefault();
                void refreshAdminAll(
                  undefined,
                  undefined,
                  activityFilter,
                  activityUserId,
                  activitySearch
                );
              }}
              className="rounded-xl border border-slate-200 bg-white p-2.5 grid grid-cols-1 sm:grid-cols-12 gap-2 items-center"
            >
              <div className="sm:col-span-5 relative flex items-center">
                <Search
                  className="w-3.5 h-3.5 text-slate-400 absolute left-3 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  id="act-user-search"
                  name="search"
                  type="search"
                  aria-label="Search user or activity"
                  spellCheck={false}
                  autoCorrect="off"
                  autoCapitalize="off"
                  enterKeyHint="search"
                  value={activitySearch}
                  onChange={(e) => {
                    const q = e.target.value;
                    setActivitySearch(q);
                    if (q === '') {
                      void refreshAdminAll(
                        undefined,
                        undefined,
                        activityFilter,
                        activityUserId,
                        ''
                      );
                    }
                  }}
                  placeholder="Search user, flat, or event…"
                  className="w-full rounded-lg border border-slate-300 bg-white pl-8 pr-7 py-1.5 text-xs text-slate-900"
                />
                {activitySearch && (
                  <button
                    type="button"
                    onClick={() => {
                      setActivitySearch('');
                      void refreshAdminAll(
                        undefined,
                        undefined,
                        activityFilter,
                        activityUserId,
                        ''
                      );
                    }}
                    aria-label="Clear search query"
                    className="absolute right-2 rounded p-0.5 text-slate-400 hover:text-slate-700 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                )}
              </div>

              <div className="sm:col-span-4">
                <select
                  id="act-user-select"
                  name="user_id"
                  aria-label="Filter by user"
                  value={activityUserId ?? ''}
                  onChange={(e) => {
                    const nextUid = e.target.value ? Number(e.target.value) : null;
                    setActivityUserId(nextUid);
                    void refreshAdminAll(
                      undefined,
                      undefined,
                      activityFilter,
                      nextUid,
                      activitySearch
                    );
                  }}
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700"
                >
                  <option value="">All Users</option>
                  {activityUserSummaries.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.full_name} ({u.badge}) {u.is_suspect ? '⚠️' : ''} ({u.activity_count})
                    </option>
                  ))}
                </select>
              </div>

              <div className="sm:col-span-3 flex items-center gap-1.5">
                <select
                  id="act-filter"
                  name="type"
                  aria-label="Filter by event type"
                  value={activityFilter}
                  onChange={(e) => {
                    const nextType = e.target.value;
                    setActivityFilter(nextType);
                    void refreshAdminAll(
                      undefined,
                      undefined,
                      nextType,
                      activityUserId,
                      activitySearch
                    );
                  }}
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700"
                >
                  <option value="all">All Events</option>
                  <option value="SUSPECT_FLAGGED">Suspect Flagged</option>
                  <option value="USER_REPORTED">User Reported</option>
                  <option value="CALL_INITIATED">Calls</option>
                  <option value="SEAT_BOOKED">Bookings</option>
                  <option value="SEAT_CANCELLED">Cancellations</option>
                  <option value="RIDE_CREATED">Rides Posted</option>
                  <option value="USER_REGISTERED">Registrations</option>
                  <option value="USER_APPROVED">Approvals</option>
                  <option value="USER_REMOVED">Removals</option>
                </select>

                <button
                  type="submit"
                  className="rounded-lg bg-slate-800 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-700 cursor-pointer shrink-0"
                >
                  Go
                </button>
              </div>
            </form>

            {/* COMPACT END-TO-END USER TIMELINE CARD (WHEN A SPECIFIC USER IS SELECTED) */}
            {selectedUserProfile && (
              <div className="rounded-xl border border-slate-300 bg-white p-3.5 space-y-3 shadow-2xs">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
                  <div className="flex flex-wrap items-center gap-2 min-w-0">
                    <span className="rounded-md bg-slate-800 px-2 py-0.5 text-[10px] font-semibold uppercase text-amber-300">
                      User Timeline
                    </span>
                    <h2 className="text-sm font-bold text-slate-900">
                      {selectedUserProfile.full_name}
                    </h2>
                    <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] font-medium text-slate-600">
                      {selectedUserProfile.tower} • Flat {selectedUserProfile.flat_number}
                    </span>
                    <span className="font-mono text-[11px] text-slate-400">
                      {selectedUserProfile.phone_masked}
                    </span>
                    {selectedUserProfile.is_suspect && (
                      <span className="rounded-full bg-rose-50 border border-rose-200 px-2 py-0.5 text-[10px] font-bold text-rose-800">
                        Suspect ({selectedUserProfile.suspect_score})
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5">
                    {selectedUserProfile.role !== 'admin' &&
                      selectedUserProfile.status !== 'removed' && (
                        <button
                          type="button"
                          onClick={() =>
                            setRemoveTarget({
                              id: selectedUserProfile.id,
                              name: selectedUserProfile.full_name,
                              flat: `${selectedUserProfile.tower}, Flat ${selectedUserProfile.flat_number}`,
                            })
                          }
                          className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-semibold text-rose-800 hover:bg-rose-100 cursor-pointer"
                        >
                          <UserX className="w-3 h-3" aria-hidden="true" />
                          Remove
                        </button>
                      )}
                    <button
                      type="button"
                      onClick={() => {
                        setActivityUserId(null);
                        void refreshAdminAll(
                          undefined,
                          undefined,
                          activityFilter,
                          null,
                          activitySearch
                        );
                      }}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
                    >
                      <X className="w-3 h-3" aria-hidden="true" />
                      Close
                    </button>
                  </div>
                </div>

                {/* Slim Stat Strip */}
                <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5 text-center text-xs">
                  {[
                    { label: 'Events', val: selectedUserProfile.end_to_end_timeline.length },
                    { label: 'Rides', val: selectedUserProfile.total_rides_posted },
                    { label: 'Booked', val: selectedUserProfile.total_bookings },
                    { label: 'Calls', val: selectedUserProfile.total_calls_made },
                    { label: 'Cancelled', val: selectedUserProfile.total_cancellations },
                    { label: 'Reports', val: selectedUserProfile.total_reports ?? 0 },
                  ].map((st) => (
                    <div
                      key={st.label}
                      className="rounded-lg bg-slate-50 border border-slate-100 px-2 py-1"
                    >
                      <span className="text-[10px] text-slate-400 block">{st.label}</span>
                      <strong className="font-mono text-xs text-slate-800">{st.val}</strong>
                    </div>
                  ))}
                </div>

                {/* Compact Chronological Journey List */}
                <ol className="space-y-1 max-h-72 overflow-y-auto pr-1">
                  {selectedUserProfile.end_to_end_timeline.map((step, idx) => (
                    <li
                      key={step.id}
                      className="rounded-lg border border-slate-100 bg-slate-50/60 px-2.5 py-1 text-xs flex items-center justify-between gap-2"
                    >
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="font-mono text-[10px] text-slate-400 shrink-0">
                          #{idx + 1}
                        </span>
                        <span
                          className={`rounded px-1.5 py-0.2 font-mono text-[10px] font-semibold shrink-0 ${
                            step.action_type === 'SUSPECT_FLAGGED' ||
                            step.action_type === 'USER_REMOVED' ||
                            step.action_type === 'USER_REPORTED'
                              ? 'bg-rose-50 text-rose-800 border border-rose-200'
                              : step.action_type === 'CALL_INITIATED'
                              ? 'bg-amber-50 text-amber-800 border border-amber-200'
                              : 'bg-white text-slate-700 border border-slate-200'
                          }`}
                        >
                          {formatActionLabel(step.action_type)}
                        </span>
                        <span className="text-slate-700 truncate" title={step.description}>
                          {step.description}
                        </span>
                      </div>
                      <span className="font-mono text-[10px] text-slate-400 shrink-0">
                        {formatTimestampShort(step.created_at)}
                      </span>
                    </li>
                  ))}
                </ol>
              </div>
            )}

            {/* VIEW MODE A: GROUPED BY USER (COMPACT CARDS) */}
            {activityViewMode === 'by_user' ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {activityUserSummaries
                  .filter((u) => {
                    if (!activitySearch.trim()) return true;
                    const q = activitySearch.toLowerCase();
                    return (
                      u.full_name.toLowerCase().includes(q) ||
                      u.flat_number.toLowerCase().includes(q) ||
                      u.tower.toLowerCase().includes(q) ||
                      u.phone_masked.toLowerCase().includes(q)
                    );
                  })
                  .map((u) => (
                    <article
                      key={u.id}
                      className={`rounded-xl border bg-white p-3 space-y-2 shadow-2xs ${
                        u.is_suspect ? 'border-rose-200' : 'border-slate-200'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => void openUserEndToEndActivity(u.id)}
                              className="text-xs font-bold text-slate-900 hover:text-amber-800 underline decoration-slate-300 underline-offset-2 truncate cursor-pointer text-left"
                            >
                              {u.full_name}
                            </button>
                            {u.is_suspect && (
                              <span className="rounded-full bg-rose-50 border border-rose-200 px-1.5 py-0.2 text-[9px] font-bold text-rose-800">
                                Suspect
                              </span>
                            )}
                          </div>
                          <span className="text-[10px] text-slate-400 block">
                            {u.badge} • {formatTimestampShort(u.last_activity_at)}
                          </span>
                        </div>

                        <button
                          type="button"
                          onClick={() => void openUserEndToEndActivity(u.id)}
                          aria-label={`View all ${u.activity_count} events for ${u.full_name}`}
                          className="rounded-lg bg-slate-800 px-2 py-1 text-[11px] font-semibold text-white hover:bg-slate-700 cursor-pointer shrink-0"
                        >
                          {u.activity_count} events →
                        </button>
                      </div>

                      <div className="grid grid-cols-4 gap-1 text-center bg-slate-50 rounded-lg px-2 py-1 text-[10px] font-mono text-slate-600">
                        <span>B:{u.total_bookings}</span>
                        <span>C:{u.total_calls_made}</span>
                        <span>X:{u.total_cancellations}</span>
                        <span>R:{u.total_reports ?? 0}</span>
                      </div>
                    </article>
                  ))}
              </div>
            ) : (
              /* VIEW MODE B: COMPACT SCANNABLE ACTIVITY STREAM */
              <div className="rounded-xl border border-slate-200 bg-white divide-y divide-slate-100 overflow-hidden">
                {activityLogs.length === 0 ? (
                  <p className="text-center text-xs text-slate-500 py-6">
                    No activity events match the current filter.
                  </p>
                ) : (
                  activityLogs.map((lg) => (
                    <div
                      key={lg.id}
                      className="px-3 py-2 flex flex-wrap sm:flex-nowrap items-center justify-between gap-2 text-xs hover:bg-slate-50/70 transition-colors"
                    >
                      <div className="flex items-center gap-2 min-w-0 flex-1">
                        <span
                          className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold shrink-0 ${
                            lg.action_type === 'SUSPECT_FLAGGED' ||
                            lg.action_type === 'USER_REMOVED' ||
                            lg.action_type === 'USER_REPORTED'
                              ? 'bg-rose-50 text-rose-800 border border-rose-200'
                              : lg.action_type === 'CALL_INITIATED'
                              ? 'bg-amber-50 text-amber-800 border border-amber-200'
                              : lg.action_type === 'SEAT_BOOKED' ||
                                lg.action_type === 'USER_APPROVED'
                              ? 'bg-teal-50 text-teal-800 border border-teal-200/70'
                              : 'bg-slate-100 text-slate-700'
                          }`}
                        >
                          {formatActionLabel(lg.action_type)}
                        </span>

                        {lg.actor_user_id ? (
                          <button
                            type="button"
                            onClick={() =>
                              lg.actor_user_id && void openUserEndToEndActivity(lg.actor_user_id)
                            }
                            className="font-semibold text-slate-900 hover:text-amber-800 underline decoration-slate-300 underline-offset-2 shrink-0 cursor-pointer"
                          >
                            {lg.actor_name}
                          </button>
                        ) : (
                          <span className="font-medium text-slate-800 shrink-0">
                            {lg.actor_name}
                          </span>
                        )}

                        <span className="text-slate-600 truncate" title={lg.description}>
                          {lg.description}
                        </span>
                      </div>

                      <div className="flex items-center gap-2 shrink-0 ml-auto">
                        {lg.ride_id && (
                          <span className="rounded bg-slate-100 px-1.5 py-0.2 font-mono text-[10px] text-slate-500">
                            #{lg.ride_id}
                          </span>
                        )}
                        <span className="font-mono text-[10px] text-slate-400 whitespace-nowrap">
                          {formatTimestampShort(lg.created_at)}
                        </span>
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}
          </section>
        )}
      </main>

      {/* =====================================================================
          DESTRUCTIVE CONFIRMATION DIALOG: REMOVE USER FROM COMMUNITY
         ===================================================================== */}
      <ModalDialog
        open={Boolean(removeTarget)}
        onClose={() => setRemoveTarget(null)}
        title="Remove Resident from Community?"
        subtitle="Immediate session revocation & account block"
      >
        {removeTarget && (
          <div className="space-y-3.5 text-xs">
            <p className="text-slate-600 leading-relaxed">
              You are removing <strong className="text-slate-900">{removeTarget.name}</strong> ({removeTarget.flat}). Their active sessions will be terminated immediately and any open seat bookings will be released.
            </p>

            <div className="form-field">
              <label htmlFor="remove-reason" className="block text-xs font-semibold text-slate-700 mb-1">
                Audit Reason
              </label>
              <input
                id="remove-reason"
                type="text"
                value={removeReason}
                onChange={(e) => setRemoveReason(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs text-slate-900"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                autoFocus
                onClick={() => setRemoveTarget(null)}
                className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={removingBusy}
                onClick={handleConfirmRemoveUser}
                className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2 text-xs font-semibold text-rose-800 hover:bg-rose-100 cursor-pointer"
              >
                <UserX className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{removingBusy ? 'Removing…' : 'Confirm Remove'}</span>
              </button>
            </div>
          </div>
        )}
      </ModalDialog>

      {/* =====================================================================
          MODAL: CONFIRM RESIDENT APPROVAL WITH MANDATORY DECLARATION CHECKBOX
         ===================================================================== */}
      <ModalDialog
        open={Boolean(approveTarget)}
        onClose={() => {
          setApproveTarget(null);
          setApproveDeclarationChecked(false);
        }}
        title={approveTarget ? `Approve ${approveTarget.full_name}?` : 'Approve Resident?'}
        subtitle={
          approveTarget
            ? `${approveTarget.community_name} • ${approveTarget.tower}, Floor ${approveTarget.floor_number}, Flat ${approveTarget.flat_number}`
            : undefined
        }
      >
        {approveTarget && (
          <form onSubmit={executeConfirmedApprovePending} className="space-y-4 text-xs">
            <div className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 space-y-1.5 text-slate-700">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <strong className="text-sm text-slate-900">{approveTarget.full_name}</strong>
                <span className="font-mono text-[11px] text-teal-800">
                  {approveTarget.phone_masked}
                </span>
              </div>
              <p className="text-slate-600">
                Residence:{' '}
                <strong>
                  {approveTarget.tower}, Floor {approveTarget.floor_number}, Flat{' '}
                  {approveTarget.flat_number}
                </strong>
              </p>
              {approveTarget.join_comment && (
                <p className="text-slate-600 italic border-t border-slate-200 pt-1.5 mt-1">
                  “{approveTarget.join_comment}”
                </p>
              )}
            </div>

            <label
              htmlFor="admin-approve-declaration"
              className="flex items-start gap-2.5 rounded-xl border border-amber-300/90 bg-amber-50/70 p-3 text-slate-800 cursor-pointer select-none"
            >
              <input
                id="admin-approve-declaration"
                name="declaration_accepted"
                type="checkbox"
                required
                checked={approveDeclarationChecked}
                onChange={(e) => setApproveDeclarationChecked(e.target.checked)}
                className="mt-0.5 shrink-0 cursor-pointer"
              />
              <span className="leading-relaxed font-medium">
                I hereby declare and confirm that I have verified the society residency records for{' '}
                <strong>{approveTarget.full_name}</strong> (
                <strong>
                  {approveTarget.tower}, Flat {approveTarget.flat_number}
                </strong>
                ) in <strong>{approveTarget.community_name}</strong> and authorize their access to
                the M-AutoShare community portal.
              </span>
            </label>

            <div className="flex items-center justify-between gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  setApproveTarget(null);
                  setApproveDeclarationChecked(false);
                }}
                className="rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>

              <button
                type="submit"
                disabled={!approveDeclarationChecked || approvingBusy}
                className="inline-flex items-center gap-1.5 rounded-xl bg-slate-800 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-700 disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
              >
                <UserCheck className="w-3.5 h-3.5 text-amber-300" aria-hidden="true" />
                <span>{approvingBusy ? 'Approving…' : 'Confirm & Approve'}</span>
              </button>
            </div>
          </form>
        )}
      </ModalDialog>
    </div>
  );
}
