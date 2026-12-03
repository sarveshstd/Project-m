'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Plus,
  RefreshCw,
  ShieldCheck,
  UserCheck,
  LogOut,
  Eye,
  EyeOff,
  Clock,
  Building2,
  Layers,
  Home,
  MessageSquare,
  CheckCircle2,
  AlertTriangle,
  CarFront,
  CalendarCheck2,
  Sparkles,
  Lock,
  User,
  Camera,
  Trash2,
  Flag,
  KeyRound,
} from 'lucide-react';
import {
  api,
  ApiError,
  PendingNeighbour,
  PublicUser,
  RideTemplate,
  setCsrfToken,
  ShareRide,
} from '@/lib/api';
import {
  AutoLogo,
  AutoLineLoader,
  formatStandDayHeader,
  formatTime12h,
  formatTimestampShort,
} from '@/components/AutoLogo';
import { ModalDialog } from '@/components/ModalDialog';
import { RideCard } from '@/components/RideCard';
import { ThemeSwitcher } from '@/components/ThemeSwitcher';

type ResidentTab = 'stand' | 'mytrips' | 'approvals' | 'profile';

const REPORT_REASONS = [
  'Fake booking / Immediate cancel after call',
  'No-show at auto stand without notice',
  'Inappropriate or rude behaviour',
  'Spam or misleading ride listing',
] as const;

async function resizeImageToDataUrl(file: File, maxSize: number = 160): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read selected image file.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Selected file is not a valid image.'));
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = maxSize;
        canvas.height = maxSize;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Browser canvas unavailable.'));
          return;
        }
        // Center-crop square
        const minSide = Math.min(img.width, img.height);
        const sx = (img.width - minSide) / 2;
        const sy = (img.height - minSide) / 2;
        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, maxSize, maxSize);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.82);
        resolve(dataUrl);
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

function getSuggestedTimeRange(): { start: string; end: string } {
  const now = new Date();
  const startDt = new Date(now.getTime() + 15 * 60 * 1000);
  const endDt = new Date(startDt.getTime() + 20 * 60 * 1000);
  const pad = (n: number) => String(n).padStart(2, '0');
  const capToday = (dt: Date) => {
    if (dt.getDate() !== now.getDate()) {
      return '23:55';
    }
    return `${pad(dt.getHours())}:${pad(dt.getMinutes())}`;
  };
  const s = capToday(startDt);
  let e = capToday(endDt);
  if (e <= s) {
    e = '23:59';
  }
  return { start: s, end: e };
}

export default function HomePage() {
  const [booting, setBooting] = useState(true);
  const [user, setUser] = useState<PublicUser | null>(null);
  const [serverDate, setServerDate] = useState<string>('');
  const [activeTab, setActiveTab] = useState<ResidentTab>('stand');

  // Toast / polite live region
  const [toast, setToast] = useState<{ tone: 'success' | 'error' | 'info'; text: string } | null>(
    null
  );

  // Sign-In state
  const [loginId, setLoginId] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [showLoginPwd, setShowLoginPwd] = useState(false);
  const [loginBusy, setLoginBusy] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);

  // Rides & Approvals data
  const [rides, setRides] = useState<ShareRide[]>([]);
  const [rideTemplates, setRideTemplates] = useState<RideTemplate[]>([]);
  const [pendingNeighbours, setPendingNeighbours] = useState<PendingNeighbour[]>([]);
  const [pendingCountBadge, setPendingCountBadge] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const [busyRideId, setBusyRideId] = useState<number | null>(null);
  const [busyApproveId, setBusyApproveId] = useState<number | null>(null);

  // Post Ride Modal (Streamlined 3-Step 1-Tap Experience)
  const [postModalOpen, setPostModalOpen] = useState(false);
  const [selectedTemplateId, setSelectedTemplateId] = useState<number | null>(null);
  const [isCustomRoute, setIsCustomRoute] = useState(false);
  const [pickupPoint, setPickupPoint] = useState('Main Gate 1 Auto Stand');
  const [dropPoint, setDropPoint] = useState('');
  const [startsInMins, setStartsInMins] = useState<number | null>(10);
  const [isCustomTime, setIsCustomTime] = useState(false);
  const [startTime, setStartTime] = useState('');
  const [endTime, setEndTime] = useState('');
  const [seatsTotal, setSeatsTotal] = useState<number>(2);
  const [rideNote, setRideNote] = useState('');
  const [postRideBusy, setPostRideBusy] = useState(false);
  const [postRideError, setPostRideError] = useState<string | null>(null);

  // Cancel Confirmation Modal (for both cancelling a booked seat and cancelling own posted ride)
  const [cancelConfirmTarget, setCancelConfirmTarget] = useState<{
    mode: 'seat' | 'own_ride';
    ride: ShareRide;
  } | null>(null);

  // Approve Neighbour Confirmation Modal with Mandatory Declaration Checkbox
  const [approveConfirmTarget, setApproveConfirmTarget] = useState<PendingNeighbour | null>(null);
  const [approveDeclarationChecked, setApproveDeclarationChecked] = useState(false);

  // Report User Modal
  const [reportTarget, setReportTarget] = useState<{
    id: number;
    name: string;
    rideId: number;
  } | null>(null);
  const [reportReason, setReportReason] = useState<string>(REPORT_REASONS[0]);
  const [reportDetails, setReportDetails] = useState('');
  const [reportBusy, setReportBusy] = useState(false);

  // Profile Edit State
  const [profName, setProfName] = useState('');
  const [profTower, setProfTower] = useState('');
  const [profFloor, setProfFloor] = useState('');
  const [profFlat, setProfFlat] = useState('');
  const [profBio, setProfBio] = useState('');
  const [profAvatar, setProfAvatar] = useState<string | null>(null);
  const [profSaving, setProfSaving] = useState(false);

  // Password Update State
  const [curPassword, setCurPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [pwdSaving, setPwdSaving] = useState(false);

  const showNotice = useCallback((tone: 'success' | 'error' | 'info', text: string) => {
    setToast({ tone, text });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 4500);
    return () => clearTimeout(t);
  }, [toast]);

  const loadPortalData = useCallback(async (currentUser: PublicUser) => {
    if (currentUser.status !== 'approved' && currentUser.role !== 'admin') return;
    setRefreshing(true);
    try {
      const [ridesRes, pendingRes] = await Promise.all([
        api.listRides(),
        api.listPendingApprovals(),
      ]);
      setRides(ridesRes.rides);
      if (ridesRes.ride_templates) {
        setRideTemplates(ridesRes.ride_templates);
      }
      setServerDate(ridesRes.today);
      setPendingNeighbours(pendingRes.pending_users);
      setPendingCountBadge(pendingRes.pending_users.length);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        setUser(null);
      }
    } finally {
      setRefreshing(false);
    }
  }, []);

  const checkSession = useCallback(async () => {
    try {
      const res = await api.me();
      setServerDate(res.server_date);
      if (res.authenticated && res.user) {
        setCsrfToken(res.csrf_token);
        setUser(res.user);
        setPendingCountBadge(res.pending_approvals_count ?? 0);
        if (res.user.status === 'approved' || res.user.role === 'admin') {
          await loadPortalData(res.user);
        }
      } else {
        setUser(null);
      }
    } catch {
      setUser(null);
    } finally {
      setBooting(false);
    }
  }, [loadPortalData]);

  useEffect(() => {
    void checkSession();
  }, [checkSession]);

  // Sync profile form fields when user changes
  useEffect(() => {
    if (!user) return;
    setProfName(user.full_name || '');
    setProfTower(user.tower || '');
    setProfFloor(user.floor_number || '');
    setProfFlat(user.flat_number || '');
    setProfBio(user.join_comment || '');
    setProfAvatar(user.avatar_url ?? null);
  }, [user]);

  // Periodic background refresh for live seat counts (every 20s while approved)
  useEffect(() => {
    if (!user || (user.status !== 'approved' && user.role !== 'admin')) return;
    const interval = setInterval(() => {
      void loadPortalData(user);
    }, 20000);
    return () => clearInterval(interval);
  }, [user, loadPortalData]);

  // Auto-poll every 5s when user is awaiting approval so they transition immediately once approved
  useEffect(() => {
    if (!user || user.status !== 'pending' || user.role === 'admin') return;
    const interval = setInterval(() => {
      void checkSession();
    }, 5000);
    return () => clearInterval(interval);
  }, [user, checkSession]);

  const handleLoginSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setLoginError(null);
    setLoginBusy(true);
    try {
      const res = await api.login(loginId, loginPassword, 'any');
      setCsrfToken(res.csrf_token);
      setUser(res.user);
      setLoginPassword('');
      if (res.user.status === 'approved' || res.user.role === 'admin') {
        await loadPortalData(res.user);
      }
      showNotice('success', `Welcome back, ${res.user.full_name}!`);
    } catch (err) {
      setLoginError(err instanceof Error ? err.message : 'Unable to sign in.');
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
    setUser(null);
    setRides([]);
    setPendingNeighbours([]);
    showNotice('info', 'Signed out safely.');
  };

  const openPostRideModal = () => {
    const suggested = getSuggestedTimeRange();
    setStartTime(suggested.start);
    setEndTime(suggested.end);
    setPostRideError(null);
    setStartsInMins(10);
    setIsCustomTime(false);
    setSeatsTotal(2);

    if (rideTemplates.length > 0) {
      const visibleTemplates = rideTemplates.slice(0, 3);
      const firstTpl = visibleTemplates.find((t) => t.id === selectedTemplateId) || visibleTemplates[0];
      setSelectedTemplateId(firstTpl.id);
      setPickupPoint(firstTpl.pickup_point);
      setDropPoint(firstTpl.drop_point);
      setRideNote('');
      setIsCustomRoute(false);
    } else {
      setSelectedTemplateId(null);
      setIsCustomRoute(true);
      setPickupPoint('Main Gate 1 Auto Stand');
      setDropPoint('');
      setRideNote('');
    }
    setPostModalOpen(true);
  };

  const handleSelectTemplate = (tpl: RideTemplate) => {
    setSelectedTemplateId(tpl.id);
    setIsCustomRoute(false);
    setPickupPoint(tpl.pickup_point);
    setDropPoint(tpl.drop_point);
    setRideNote('');
  };

  const handleSelectCustomRoute = () => {
    setSelectedTemplateId(null);
    setIsCustomRoute(true);
  };

  const handleCreateRide = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setPostRideError(null);
    setPostRideBusy(true);
    try {
      const res = await api.createRide({
        template_id: isCustomRoute ? null : selectedTemplateId,
        pickup_point: pickupPoint.trim(),
        drop_point: dropPoint.trim(),
        starts_in_mins: isCustomTime ? null : startsInMins,
        start_time: isCustomTime ? startTime : undefined,
        end_time: isCustomTime ? endTime : undefined,
        seats_total: seatsTotal,
        note: rideNote.trim(),
      });
      setPostModalOpen(false);
      showNotice('success', res.message);
      if (user) await loadPortalData(user);
    } catch (err) {
      setPostRideError(err instanceof Error ? err.message : 'Could not publish ride.');
    } finally {
      setPostRideBusy(false);
    }
  };

  const handleBookSeat = async (rideId: number) => {
    setBusyRideId(rideId);
    try {
      const res = await api.bookSeat(rideId);
      showNotice('success', res.message);
      if (user) await loadPortalData(user);
    } catch (err) {
      showNotice('error', err instanceof Error ? err.message : 'Unable to book seat.');
    } finally {
      setBusyRideId(null);
    }
  };

  const handleCancelSeat = (rideId: number) => {
    const targetRide = rides.find((r) => r.id === rideId);
    if (targetRide) {
      setCancelConfirmTarget({ mode: 'seat', ride: targetRide });
    }
  };

  const handleCancelOwnRide = (rideId: number) => {
    const targetRide = rides.find((r) => r.id === rideId);
    if (targetRide) {
      setCancelConfirmTarget({ mode: 'own_ride', ride: targetRide });
    }
  };

  const executeConfirmedCancel = async () => {
    if (!cancelConfirmTarget) return;
    const { mode, ride } = cancelConfirmTarget;
    setBusyRideId(ride.id);
    try {
      const res =
        mode === 'seat' ? await api.cancelSeat(ride.id) : await api.cancelRide(ride.id);
      setCancelConfirmTarget(null);
      showNotice('info', res.message);
      if (user) await loadPortalData(user);
    } catch (err) {
      showNotice(
        'error',
        err instanceof Error
          ? err.message
          : mode === 'seat'
            ? 'Unable to cancel seat.'
            : 'Unable to cancel ride.'
      );
    } finally {
      setBusyRideId(null);
    }
  };

  const handleCallCreator = async (ride: ShareRide) => {
    setBusyRideId(ride.id);
    try {
      const res = await api.initiateCall(ride.id);
      showNotice('info', `Call to ${ride.creator.display_name} logged for safety. Opening dialer…`);
      if (user) void loadPortalData(user);
      window.location.href = res.dial_uri;
    } catch (err) {
      showNotice('error', err instanceof Error ? err.message : 'Could not initiate call.');
    } finally {
      setBusyRideId(null);
    }
  };

  const openApproveConfirmation = (target: PendingNeighbour) => {
    setApproveDeclarationChecked(false);
    setApproveConfirmTarget(target);
  };

  const executeConfirmedApproveNeighbour = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!approveConfirmTarget || !approveDeclarationChecked) return;
    const targetUserId = approveConfirmTarget.id;
    setBusyApproveId(targetUserId);
    try {
      const res = await api.approveNeighbour(targetUserId, true);
      const remaining = pendingNeighbours.filter((p) => p.id !== targetUserId);
      setPendingNeighbours(remaining);
      setPendingCountBadge(remaining.length);
      setApproveConfirmTarget(null);
      setApproveDeclarationChecked(false);
      if (remaining.length === 0 && activeTab === 'approvals') {
        setActiveTab('stand');
      }
      showNotice('success', res.message);
      if (user) await loadPortalData(user);
    } catch (err) {
      showNotice('error', err instanceof Error ? err.message : 'Approval failed.');
    } finally {
      setBusyApproveId(null);
    }
  };

  const openReportUserModal = (targetUser: { id: number; name: string }, rideId: number) => {
    setReportReason(REPORT_REASONS[0]);
    setReportDetails('');
    setReportTarget({ id: targetUser.id, name: targetUser.name, rideId });
  };

  const handleSubmitReportUser = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!reportTarget) return;
    setReportBusy(true);
    try {
      const res = await api.reportUser({
        reported_user_id: reportTarget.id,
        ride_id: reportTarget.rideId,
        reason: reportReason,
        details: reportDetails,
      });
      setReportTarget(null);
      setReportDetails('');
      showNotice('info', res.message);
    } catch (err) {
      showNotice('error', err instanceof Error ? err.message : 'Could not submit report.');
    } finally {
      setReportBusy(false);
    }
  };

  const handleAvatarFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const resized = await resizeImageToDataUrl(file, 160);
      setProfAvatar(resized);
      if (user) {
        setProfSaving(true);
        const res = await api.updateProfile({
          full_name: profName || user.full_name,
          tower: profTower || user.tower,
          floor_number: profFloor || user.floor_number,
          flat_number: profFlat || user.flat_number,
          join_comment: profBio,
          avatar_url: resized,
        });
        setUser(res.user);
        showNotice('success', 'Profile picture updated!');
        await loadPortalData(res.user);
      }
    } catch (err) {
      showNotice('error', err instanceof Error ? err.message : 'Could not process image.');
    } finally {
      setProfSaving(false);
      e.target.value = '';
    }
  };

  const handleRemoveAvatar = async () => {
    setProfAvatar(null);
    if (!user) return;
    setProfSaving(true);
    try {
      const res = await api.updateProfile({
        full_name: profName || user.full_name,
        tower: profTower || user.tower,
        floor_number: profFloor || user.floor_number,
        flat_number: profFlat || user.flat_number,
        join_comment: profBio,
        avatar_url: '',
      });
      setUser(res.user);
      showNotice('info', 'Profile picture removed.');
      await loadPortalData(res.user);
    } catch (err) {
      showNotice('error', err instanceof Error ? err.message : 'Could not remove photo.');
    } finally {
      setProfSaving(false);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setProfSaving(true);
    try {
      const res = await api.updateProfile({
        full_name: profName,
        tower: profTower,
        floor_number: profFloor,
        flat_number: profFlat,
        join_comment: profBio,
        avatar_url: profAvatar ?? '',
      });
      setUser(res.user);
      showNotice('success', res.message);
      await loadPortalData(res.user);
    } catch (err) {
      showNotice('error', err instanceof Error ? err.message : 'Could not update profile.');
    } finally {
      setProfSaving(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setPwdSaving(true);
    try {
      const res = await api.changePassword(curPassword, newPassword);
      setCurPassword('');
      setNewPassword('');
      showNotice('success', res.message);
    } catch (err) {
      showNotice('error', err instanceof Error ? err.message : 'Could not update password.');
    } finally {
      setPwdSaving(false);
    }
  };

  const availableRides = useMemo(() => rides.filter((r) => !r.is_disabled), [rides]);
  const otherRides = useMemo(() => rides.filter((r) => r.is_disabled), [rides]);

  const myBookedRides = useMemo(() => rides.filter((r) => Boolean(r.my_booking)), [rides]);
  const myPostedRides = useMemo(() => rides.filter((r) => r.is_mine), [rides]);

  // Find the top-most active open ride ID for the Latest badge
  const topActiveRideId = useMemo(() => {
    const firstActive = rides.find((r) => !r.is_disabled && r.status === 'open');
    return firstActive ? firstActive.id : null;
  }, [rides]);

  const departurePreviewText = useMemo(() => {
    if (isCustomTime) {
      return startTime && endTime
        ? `Custom window: ${formatTime12h(startTime)} – ${formatTime12h(endTime)}`
        : 'Enter departure window';
    }
    if (startsInMins) {
      const d = new Date(Date.now() + startsInMins * 60 * 1000);
      let h = d.getHours();
      const m = String(d.getMinutes()).padStart(2, '0');
      const ampm = h >= 12 ? 'PM' : 'AM';
      h = h % 12 || 12;
      return `Leaves ~${h}:${m} ${ampm} today (${startsInMins}m countdown, 20m window)`;
    }
    return '';
  }, [isCustomTime, startTime, endTime, startsInMins]);

  if (booting) {
    return (
      <main id="main-content" className="min-h-dvh flex flex-col items-center justify-center bg-slate-50 text-slate-900 p-6">
        <AutoLineLoader label="Starting M-ShareAuto Stand…" />
      </main>
    );
  }

  // =========================================================================
  // 1. UNAUTHENTICATED VIEW — RESIDENT SIGN IN
  // =========================================================================
  if (!user) {
    return (
      <div className="min-h-dvh flex flex-col bg-slate-50">
        <div className="auto-stripe" aria-hidden="true" />
        <header className="bg-white border-b border-slate-200">
          <div className="max-w-5xl mx-auto px-4 py-3 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <AutoLogo className="w-9 h-9 shrink-0" />
              <div>
                <span className="text-base font-bold tracking-tight text-slate-900 block leading-tight">
                  M-ShareAuto
                </span>
                <span className="text-xs text-slate-500">
                  Gated Community Auto Pool
                </span>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <ThemeSwitcher />
              <Link
                href="/admin/"
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors"
              >
                Admin Portal
              </Link>
            </div>
          </div>
        </header>

        <main id="main-content" className="flex-1 max-w-md w-full mx-auto px-4 py-8">
          <div aria-live="polite" className="mb-3">
            {toast && (
              <div className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-semibold text-slate-900 shadow-xs">
                {toast.text}
              </div>
            )}
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden">
            <div className="border-b border-slate-100 px-6 py-5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <AutoLogo className="w-7 h-7 shrink-0" />
                  <span className="text-sm font-extrabold tracking-tight text-slate-900">
                    M-ShareAuto
                  </span>
                </div>
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 border border-amber-200 px-2.5 py-0.5 text-[11px] font-semibold text-amber-900">
                  <ShieldCheck className="w-3.5 h-3.5 text-amber-600" aria-hidden="true" />
                  Verified Residents
                </span>
              </div>
              <h1 className="mt-2.5 text-xl font-bold tracking-tight text-slate-900">
                Sign in to M-ShareAuto
              </h1>
              <p className="mt-1 text-xs text-slate-500">
                Share meter-autos safely with verified neighbours from your society.
              </p>
            </div>

            <form method="post" action="/api/auth.php?action=login" onSubmit={handleLoginSubmit} className="p-6 space-y-4">
              {loginError && (
                <div
                  role="alert"
                  className="rounded-xl border border-rose-200 bg-rose-50/70 px-3.5 py-2.5 text-xs font-medium text-rose-800 flex items-start gap-2"
                >
                  <AlertTriangle className="w-4 h-4 shrink-0 text-rose-500 mt-0.5" aria-hidden="true" />
                  <span>{loginError}</span>
                </div>
              )}

              <div className="form-field">
                <label htmlFor="signin-identifier" className="block text-xs font-semibold text-slate-800 mb-1">
                  Mobile Number
                </label>
                <span id="signin-id-hint" className="block text-xs text-slate-500 mb-1.5">
                  10-digit registered mobile number (masked everywhere).
                </span>
                <input
                  id="signin-identifier"
                  name="identifier"
                  type="tel"
                  inputMode="tel"
                  autoComplete="username"
                  spellCheck={false}
                  autoCorrect="off"
                  autoCapitalize="off"
                  enterKeyHint="next"
                  required
                  aria-describedby="signin-id-hint"
                  value={loginId}
                  onChange={(e) => setLoginId(e.target.value)}
                  placeholder="e.g. 9820111221"
                  className="w-full rounded-xl border border-slate-400 bg-white px-3.5 py-2 text-slate-900 font-medium focus:border-slate-900"
                />
                <div className="field-error-msg">
                  <span aria-hidden="true">⚠</span> Please enter your registered mobile number.
                </div>
              </div>

              <div className="form-field">
                <div className="flex items-center justify-between mb-1">
                  <label htmlFor="signin-password" className="text-xs font-semibold text-slate-800">
                    Password
                  </label>
                  <button
                    type="button"
                    aria-pressed={showLoginPwd}
                    aria-describedby="pwd-toggle-warn"
                    onClick={() => setShowLoginPwd((v) => !v)}
                    className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-900 px-1.5 py-0.5 rounded cursor-pointer"
                  >
                    {showLoginPwd ? (
                      <>
                        <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />
                        Hide
                      </>
                    ) : (
                      <>
                        <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                        Show
                      </>
                    )}
                  </button>
                  <span id="pwd-toggle-warn" className="visually-hidden">
                    Warning: showing your password displays it on your screen.
                  </span>
                </div>
                <input
                  id="signin-password"
                  name="password"
                  type={showLoginPwd ? 'text' : 'password'}
                  autoComplete="current-password"
                  enterKeyHint="done"
                  required
                  value={loginPassword}
                  onChange={(e) => setLoginPassword(e.target.value)}
                  className="w-full rounded-xl border border-slate-400 bg-white px-3.5 py-2 text-slate-900 font-medium focus:border-slate-900"
                />
                <div className="field-error-msg">
                  <span aria-hidden="true">⚠</span> Password is required.
                </div>
              </div>

              <button
                type="submit"
                disabled={loginBusy}
                className="tap-target w-full rounded-xl bg-slate-800 px-5 py-2.5 text-sm font-semibold text-white hover:bg-slate-700 disabled:opacity-60 transition-colors cursor-pointer inline-flex items-center justify-center gap-2"
              >
                <span className="h-2 w-2 rounded-full bg-amber-300" aria-hidden="true" />
                <span>{loginBusy ? 'Signing in…' : 'Sign In'}</span>
              </button>
            </form>

            <div className="bg-slate-50 border-t border-slate-200 px-6 py-4 space-y-1.5 text-xs text-slate-600">
              <p className="font-semibold text-slate-800 flex items-center gap-1.5">
                <Lock className="w-3.5 h-3.5 text-amber-600" aria-hidden="true" />
                Invite-Only Gated Community
              </p>
              <p>
                Ask your Society Admin for an invite link, then get approved by Admin or any neighbour who knows you.
              </p>
            </div>
          </div>

        </main>
      </div>
    );
  }

  // =========================================================================
  // 2. PENDING VERIFICATION VIEW
  // =========================================================================
  if (user.status === 'pending' && user.role !== 'admin') {
    return (
      <div className="min-h-dvh flex flex-col bg-slate-50">
        <div className="auto-stripe" aria-hidden="true" />
        <header className="bg-white border-b border-slate-200">
          <div className="max-w-3xl mx-auto px-4 py-3 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <AutoLogo className="w-8 h-8" />
              <span className="font-bold text-slate-900">M-ShareAuto</span>
            </div>
            <div className="flex items-center gap-2">
              <ThemeSwitcher />
              <button
                type="button"
                onClick={handleLogout}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                Sign Out
              </button>
            </div>
          </div>
        </header>

        <main id="main-content" className="flex-1 max-w-md w-full mx-auto px-4 py-10">
          <div className="rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden p-6 space-y-4">
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 border border-amber-200 px-2.5 py-0.5 text-xs font-semibold text-amber-900">
                <Clock className="w-3.5 h-3.5 text-amber-600" aria-hidden="true" />
                Awaiting Approval
              </span>
              <h1 className="mt-2.5 text-xl font-bold text-slate-900">Namaste, {user.full_name}</h1>
              <p className="mt-1 text-xs text-slate-600">
                Your join request is visible to your Society Admin and approved neighbours in{' '}
                <strong>{user.community_name}</strong>.
              </p>
            </div>

            <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 space-y-2 text-xs">
              <div className="flex flex-wrap items-center gap-3 text-slate-700">
                <span className="inline-flex items-center gap-1 font-semibold">
                  <Building2 className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                  {user.tower}
                </span>
                <span className="inline-flex items-center gap-1 font-semibold">
                  <Layers className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                  Floor {user.floor_number}
                </span>
                <span className="inline-flex items-center gap-1 font-semibold">
                  <Home className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                  Flat {user.flat_number}
                </span>
              </div>
              <p className="font-mono text-emerald-800 inline-flex items-center gap-1">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
                {user.phone_masked} (masked everywhere)
              </p>
              {user.join_comment && (
                <p className="text-slate-600 pt-1 border-t border-slate-200">
                  “{user.join_comment}”
                </p>
              )}
            </div>

            <button
              type="button"
              onClick={() => void checkSession()}
              className="tap-target w-full inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
              Check Approval Status
            </button>
          </div>
        </main>
      </div>
    );
  }

  // =========================================================================
  // 3. APPROVED RESIDENT COMMUNITY PORTAL
  // =========================================================================
  return (
    <div className="min-h-dvh flex flex-col bg-slate-50 pb-16 md:pb-8">
      <div className="auto-stripe" aria-hidden="true" />

      {/* Clean Minimal Sticky Header */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-slate-200">
        <div className="max-w-5xl mx-auto px-4 py-2.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <AutoLogo className="w-8 h-8 shrink-0" />
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="font-bold text-sm sm:text-base text-slate-900 truncate">
                  M-ShareAuto
                </span>
                <button
                  type="button"
                  onClick={() => setActiveTab('profile')}
                  className="hidden sm:inline-flex items-center gap-1.5 rounded-full bg-slate-100 hover:bg-slate-200/80 pl-1 pr-2.5 py-0.5 text-[11px] font-medium text-slate-700 transition-colors cursor-pointer"
                  title="Open Profile"
                >
                  {user.avatar_url ? (
                    <img
                      src={user.avatar_url}
                      alt={user.full_name}
                      className="w-4 h-4 rounded-full object-cover border border-slate-200"
                    />
                  ) : (
                    <span className="w-4 h-4 rounded-full bg-amber-200 text-slate-900 text-[9px] font-bold inline-flex items-center justify-center">
                      {(user.full_name || 'U').charAt(0).toUpperCase()}
                    </span>
                  )}
                  <span className="truncate max-w-[8rem]">{user.full_name}</span>
                </button>
              </div>
              <p className="text-[11px] text-slate-500 truncate">{user.community_name}</p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {user.role === 'admin' && (
              <Link
                href="/admin/"
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Admin
              </Link>
            )}

            <button
              type="button"
              onClick={openPostRideModal}
              className="inline-flex items-center gap-1.5 rounded-lg bg-amber-100/90 border border-amber-300/80 px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-amber-200/70 transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5 text-amber-700" aria-hidden="true" />
              <span>Post Auto</span>
            </button>

            <button
              type="button"
              onClick={handleLogout}
              aria-label="Sign out"
              className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
            >
              <LogOut className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Clean Desktop Navigation Bar */}
        <nav aria-label="Community sections" className="hidden md:block border-t border-slate-100 bg-white">
          <div className="max-w-5xl mx-auto px-4 flex items-center gap-1.5 py-1.5">
            {(
              [
                { id: 'stand', label: 'Auto Stand', icon: CarFront },
                { id: 'mytrips', label: `My Trips (${myBookedRides.length + myPostedRides.length})`, icon: CalendarCheck2 },
                { id: 'approvals', label: 'Approvals', icon: UserCheck, badge: pendingCountBadge },
                { id: 'profile', label: 'Profile', icon: User },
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
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${selected
                      ? 'bg-slate-800 text-white'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                    }`}
                >
                  <Icon
                    className={`w-3.5 h-3.5 ${selected ? 'text-amber-300' : ''}`}
                    aria-hidden="true"
                  />
                  <span>{tab.label}</span>
                  {'badge' in tab && tab.badge > 0 && (
                    <span className="rounded-full bg-amber-200 px-1.5 py-0.2 text-[10px] font-bold text-slate-900">
                      {tab.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </nav>
      </header>

      {/* Main Content Container */}
      <main id="main-content" className="flex-1 max-w-5xl w-full mx-auto px-4 py-4 space-y-4">
        {/* Polite Live Region for Status Updates */}
        <div aria-live="polite">
          {toast && (
            <div
              className={`rounded-xl border px-3.5 py-2.5 text-xs font-medium flex items-center justify-between gap-3 shadow-2xs ${toast.tone === 'error'
                  ? 'border-rose-200 bg-rose-50/80 text-rose-800'
                  : toast.tone === 'success'
                    ? 'border-teal-200 bg-teal-50/80 text-teal-800'
                    : 'border-slate-200 bg-white text-slate-700'
                }`}
            >
              <span>{toast.text}</span>
              <button
                type="button"
                onClick={() => setToast(null)}
                className="text-xs underline font-semibold cursor-pointer"
              >
                Dismiss
              </button>
            </div>
          )}
        </div>

        {/* TAB 1: LIVE AUTO STAND */}
        {activeTab === 'stand' && (
          <section className="space-y-4">
            {/* Compact Toolbar Header (No odd filter buttons — clean date & refresh) */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-base sm:text-lg font-bold text-slate-900">
                  Today’s Stand
                </h1>
                <span className="inline-flex items-center gap-1.5 rounded-lg bg-amber-50 border border-amber-200/80 px-2.5 py-0.5 text-xs font-semibold text-slate-800">
                  <Clock className="w-3.5 h-3.5 text-amber-600" aria-hidden="true" />
                  <span>{formatStandDayHeader(serverDate)}</span>
                </span>
              </div>

              <button
                type="button"
                onClick={() => void loadPortalData(user)}
                disabled={refreshing}
                aria-label="Refresh rides feed"
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} aria-hidden="true" />
                <span>Refresh</span>
              </button>
            </div>

            {pendingCountBadge > 0 && (
              <button
                type="button"
                onClick={() => setActiveTab('approvals')}
                className="inline-flex items-center gap-1.5 rounded-lg bg-amber-50 border border-amber-200 px-3 py-1.5 text-xs font-semibold text-amber-950 hover:bg-amber-100/70 cursor-pointer"
              >
                <UserCheck className="w-3.5 h-3.5 text-amber-700" aria-hidden="true" />
                <span>
                  {pendingCountBadge} neighbour{pendingCountBadge > 1 ? 's' : ''} awaiting verification →
                </span>
              </button>
            )}

            {/* Section 1: Available Rides (Top) */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-700">
                  <span className="h-2 w-2 rounded-full bg-teal-500" aria-hidden="true" />
                  <span>Available Rides ({availableRides.length})</span>
                </h2>
              </div>

              {availableRides.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-300 bg-white p-6 text-center space-y-2.5">
                  <AutoLogo className="w-11 h-11 mx-auto" />
                  <h3 className="text-sm font-bold text-slate-900">No Open Rides Right Now</h3>
                  <p className="text-xs text-slate-500 max-w-sm mx-auto">
                    Heading to the station, metro, or office today? Post a ride to split meter fare with neighbours.
                  </p>
                  <button
                    type="button"
                    onClick={openPostRideModal}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-slate-800 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-700 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5 text-amber-300" aria-hidden="true" />
                    Post Today’s Ride
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                  {availableRides.map((ride) => (
                    <RideCard
                      key={ride.id}
                      ride={ride}
                      isTopLatest={ride.id === topActiveRideId}
                      busyRideId={busyRideId}
                      onBookSeat={handleBookSeat}
                      onCancelSeat={handleCancelSeat}
                      onCallCreator={handleCallCreator}
                      onCancelOwnRide={handleCancelOwnRide}
                      onReportUser={openReportUserModal}
                    />
                  ))}
                </div>
              )}
            </div>

            {/* Section 2: Other Rides — Full & Closed (Bottom) */}
            {otherRides.length > 0 && (
              <div className="pt-3 border-t border-slate-200/80 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-500">
                    <span className="h-2 w-2 rounded-full bg-slate-400" aria-hidden="true" />
                    <span>Other Rides — Full & Closed ({otherRides.length})</span>
                  </h2>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                  {otherRides.map((ride) => (
                    <RideCard
                      key={ride.id}
                      ride={ride}
                      isTopLatest={false}
                      busyRideId={busyRideId}
                      onBookSeat={handleBookSeat}
                      onCancelSeat={handleCancelSeat}
                      onCallCreator={handleCallCreator}
                      onCancelOwnRide={handleCancelOwnRide}
                      onReportUser={openReportUserModal}
                    />
                  ))}
                </div>
              </div>
            )}
          </section>
        )}

        {/* TAB 2: MY TRIPS TODAY */}
        {activeTab === 'mytrips' && (
          <section className="space-y-4">
            <div>
              <h1 className="text-base sm:text-lg font-bold text-slate-900">My Trips Today</h1>
              <p className="text-xs text-slate-500">
                1 seat allowed per departure window. Cancelling re-opens the seat immediately.
              </p>
            </div>

            <div className="space-y-2">
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Booked Seats ({myBookedRides.length})
              </h2>
              {myBookedRides.length === 0 ? (
                <p className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs text-slate-500">
                  No seats booked today.
                </p>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                  {myBookedRides.map((ride) => (
                    <RideCard
                      key={ride.id}
                      ride={ride}
                      busyRideId={busyRideId}
                      onBookSeat={handleBookSeat}
                      onCancelSeat={handleCancelSeat}
                      onCallCreator={handleCallCreator}
                      onCancelOwnRide={handleCancelOwnRide}
                      onReportUser={openReportUserModal}
                    />
                  ))}
                </div>
              )}
            </div>

            <div className="space-y-2">
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Posted by Me ({myPostedRides.length})
              </h2>
              {myPostedRides.length === 0 ? (
                <p className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs text-slate-500">
                  No rides posted by you today.
                </p>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                  {myPostedRides.map((ride) => (
                    <RideCard
                      key={ride.id}
                      ride={ride}
                      busyRideId={busyRideId}
                      onBookSeat={handleBookSeat}
                      onCancelSeat={handleCancelSeat}
                      onCallCreator={handleCallCreator}
                      onCancelOwnRide={handleCancelOwnRide}
                      onReportUser={openReportUserModal}
                    />
                  ))}
                </div>
              )}
            </div>
          </section>
        )}

        {/* TAB 3: COMMUNITY NEIGHBOUR APPROVALS (COMPACT ICON CARDS) */}
        {activeTab === 'approvals' && (
          <section className="space-y-3">
            <div>
              <h1 className="text-base sm:text-lg font-bold text-slate-900">
                Verify Known Neighbours
              </h1>
              <p className="text-xs text-slate-500">
                Recognize a neighbour from your society? Approve them below. Mobile numbers stay masked everywhere.
              </p>
            </div>

            {pendingNeighbours.length === 0 ? (
              <div className="rounded-xl border border-slate-200 bg-white p-6 text-center space-y-1.5">
                <CheckCircle2 className="w-8 h-8 text-emerald-600 mx-auto" aria-hidden="true" />
                <h2 className="text-sm font-bold text-slate-900">All Caught Up</h2>
                <p className="text-xs text-slate-500">
                  No pending join requests for {user.community_name}.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                {pendingNeighbours.map((p) => (
                  <article
                    key={p.id}
                    className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-2xs space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h2 className="text-sm font-bold text-slate-900 truncate">{p.full_name}</h2>
                        <p className="text-[11px] text-slate-500 truncate">{p.community_name}</p>
                      </div>
                      <span className="text-[11px] font-mono text-slate-400 shrink-0">
                        {formatTimestampShort(p.created_at)}
                      </span>
                    </div>

                    {/* Icon-type residence details */}
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-700">
                      <span className="inline-flex items-center gap-1 font-medium">
                        <Building2 className="w-3.5 h-3.5 text-amber-600 shrink-0" aria-hidden="true" />
                        {p.tower}
                      </span>
                      <span className="inline-flex items-center gap-1 font-medium">
                        <Layers className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden="true" />
                        Flr {p.floor_number}
                      </span>
                      <span className="inline-flex items-center gap-1 font-medium">
                        <Home className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden="true" />
                        Flat {p.flat_number}
                      </span>
                      <span className="inline-flex items-center gap-1 font-mono text-[11px] text-teal-800">
                        <ShieldCheck className="w-3.5 h-3.5 text-teal-600 shrink-0" aria-hidden="true" />
                        {p.phone_masked}
                      </span>
                    </div>

                    {p.join_comment && (
                      <p className="text-xs text-slate-600 flex items-start gap-1.5 bg-slate-50 rounded-lg px-2.5 py-1.5">
                        <MessageSquare className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" aria-hidden="true" />
                        <span>{p.join_comment}</span>
                      </p>
                    )}

                    <div className="flex justify-end">
                      <button
                        type="button"
                        disabled={busyApproveId === p.id}
                        onClick={() => openApproveConfirmation(p)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-slate-800 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-700 disabled:opacity-60 cursor-pointer min-h-[30px]"
                      >
                        <UserCheck className="w-3.5 h-3.5 text-amber-300" aria-hidden="true" />
                        <span>
                          {busyApproveId === p.id
                            ? 'Approving…'
                            : `Approve ${p.full_name.split(' ')[0]}`}
                        </span>
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>
        )}

        {/* TAB 4: USER PROFILE & SAFETY RULES */}
        {activeTab === 'profile' && (
          <section className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-start">
              {/* Left Column: Profile Info & Avatar Form */}
              <div className="md:col-span-2 rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
                  <div className="flex items-center gap-3.5">
                    <div className="relative shrink-0">
                      {profAvatar ? (
                        <img
                          src={profAvatar}
                          alt={user.full_name}
                          className="w-16 h-16 rounded-full object-cover border-2 border-amber-300 shadow-2xs"
                        />
                      ) : (
                        <div className="w-16 h-16 rounded-full bg-amber-100 border-2 border-amber-300 text-slate-900 text-xl font-bold flex items-center justify-center">
                          {(user.full_name || 'R').charAt(0).toUpperCase()}
                        </div>
                      )}
                      <label
                        htmlFor="profile-avatar-upload"
                        title="Upload profile picture"
                        className="absolute -bottom-1 -right-1 w-7 h-7 rounded-full bg-slate-900 text-white flex items-center justify-center shadow cursor-pointer hover:bg-slate-700 transition-colors"
                      >
                        <Camera className="w-3.5 h-3.5 text-amber-300" aria-hidden="true" />
                        <span className="sr-only">Upload profile picture</span>
                      </label>
                      <input
                        id="profile-avatar-upload"
                        type="file"
                        accept="image/*"
                        onChange={handleAvatarFileChange}
                        className="sr-only"
                      />
                    </div>
                    <div className="min-w-0">
                      <h1 className="text-base font-bold text-slate-900 truncate">{user.full_name}</h1>
                      <p className="text-xs text-slate-500 truncate">{user.community_name}</p>
                      <div className="mt-1.5 flex flex-wrap items-center gap-2">
                        <span className="inline-flex items-center gap-1 rounded-md bg-teal-50 border border-teal-200/70 px-2 py-0.5 font-mono text-[11px] font-semibold text-teal-800">
                          <ShieldCheck className="w-3 h-3 text-teal-600" aria-hidden="true" />
                          {user.phone_masked}
                        </span>
                        <label
                          htmlFor="profile-avatar-upload"
                          className="inline-flex items-center gap-1 rounded-lg bg-amber-100/90 border border-amber-300/80 px-2.5 py-1 text-xs font-semibold text-slate-800 hover:bg-amber-200/70 transition-colors cursor-pointer"
                        >
                          <Camera className="w-3.5 h-3.5 text-amber-700" aria-hidden="true" />
                          <span>{profAvatar ? 'Change Photo' : 'Upload Photo'}</span>
                        </label>
                        {profAvatar && (
                          <button
                            type="button"
                            disabled={profSaving}
                            onClick={() => void handleRemoveAvatar()}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-600 hover:text-rose-700 hover:border-rose-200 cursor-pointer"
                          >
                            <Trash2 className="w-3 h-3" aria-hidden="true" />
                            Remove Photo
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </div>

                <form onSubmit={handleSaveProfile} className="space-y-3.5">
                  <div className="form-field">
                    <label htmlFor="prof-fullname" className="block text-xs font-semibold text-slate-700 mb-1">
                      Full Name (Shown on Ride Cards)
                    </label>
                    <input
                      id="prof-fullname"
                      type="text"
                      required
                      maxLength={120}
                      value={profName}
                      onChange={(e) => setProfName(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900"
                    />
                  </div>

                  <div className="grid grid-cols-3 gap-2.5">
                    <div className="form-field">
                      <label htmlFor="prof-tower" className="block text-xs font-semibold text-slate-700 mb-1">
                        Tower / Wing
                      </label>
                      <input
                        id="prof-tower"
                        type="text"
                        required
                        maxLength={60}
                        value={profTower}
                        onChange={(e) => setProfTower(e.target.value)}
                        className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900"
                      />
                    </div>
                    <div className="form-field">
                      <label htmlFor="prof-floor" className="block text-xs font-semibold text-slate-700 mb-1">
                        Floor
                      </label>
                      <input
                        id="prof-floor"
                        type="text"
                        required
                        maxLength={30}
                        value={profFloor}
                        onChange={(e) => setProfFloor(e.target.value)}
                        className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900"
                      />
                    </div>
                    <div className="form-field">
                      <label htmlFor="prof-flat" className="block text-xs font-semibold text-slate-700 mb-1">
                        Flat No.
                      </label>
                      <input
                        id="prof-flat"
                        type="text"
                        required
                        maxLength={40}
                        value={profFlat}
                        onChange={(e) => setProfFlat(e.target.value)}
                        className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900"
                      />
                    </div>
                  </div>

                  <div className="form-field">
                    <label htmlFor="prof-bio" className="block text-xs font-semibold text-slate-700 mb-1">
                      Neighbour Note (Visible only during verification)
                    </label>
                    <input
                      id="prof-bio"
                      type="text"
                      maxLength={300}
                      value={profBio}
                      onChange={(e) => setProfBio(e.target.value)}
                      placeholder="e.g. Commuting daily to Powai / Metro"
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900"
                    />
                  </div>

                  <div className="flex items-center justify-end pt-1">
                    <button
                      type="submit"
                      disabled={profSaving}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60 cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5 text-amber-300" aria-hidden="true" />
                      <span>{profSaving ? 'Saving…' : 'Save Profile'}</span>
                    </button>
                  </div>
                </form>
              </div>

              {/* Right Column: Theme Mode + Change Password + Compact Safety Rules */}
              <div className="space-y-4">
                <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                      <Sparkles className="w-4 h-4 text-amber-600" aria-hidden="true" />
                      Theme Mode
                    </h2>
                  </div>
                  <p className="text-xs text-slate-500">
                    Switch between Light, Dark, and Kaali-Peeli M-Auto Mode.
                  </p>
                  <div className="pt-0.5">
                    <ThemeSwitcher />
                  </div>
                </div>

                <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs space-y-3">
                  <h2 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                    <KeyRound className="w-4 h-4 text-amber-600" aria-hidden="true" />
                    Update Password
                  </h2>
                  <form onSubmit={handleChangePassword} className="space-y-2.5">
                    <div>
                      <label htmlFor="prof-cur-pwd" className="block text-xs font-medium text-slate-600 mb-1">
                        Current Password
                      </label>
                      <input
                        id="prof-cur-pwd"
                        type="password"
                        required
                        value={curPassword}
                        onChange={(e) => setCurPassword(e.target.value)}
                        className="w-full rounded-xl border border-slate-300 px-3 py-1.5 text-xs text-slate-900"
                      />
                    </div>
                    <div>
                      <label htmlFor="prof-new-pwd" className="block text-xs font-medium text-slate-600 mb-1">
                        New Password (8+ chars)
                      </label>
                      <input
                        id="prof-new-pwd"
                        type="password"
                        required
                        minLength={8}
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        className="w-full rounded-xl border border-slate-300 px-3 py-1.5 text-xs text-slate-900"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={pwdSaving}
                      className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100 disabled:opacity-50 cursor-pointer"
                    >
                      {pwdSaving ? 'Updating…' : 'Update Password'}
                    </button>
                  </form>
                </div>

                <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs space-y-2 text-xs text-slate-600">
                  <h2 className="text-xs font-bold uppercase tracking-wider text-slate-800 flex items-center gap-1.5">
                    <ShieldCheck className="w-3.5 h-3.5 text-teal-600" aria-hidden="true" />
                    Privacy & Safety
                  </h2>
                  <ul className="space-y-1.5 list-disc pl-4">
                    <li>Only your name & photo appear on ride cards — never your flat or mobile number.</li>
                    <li>1 seat per departure window; cancelling re-opens the seat immediately.</li>
                    <li>Multiple community reports or Book → Call → Cancel flags accounts for Admin review.</li>
                  </ul>
                </div>
              </div>
            </div>
          </section>
        )}
      </main>

      {/* Clean Mobile Bottom Tab Bar */}
      <nav
        aria-label="Mobile"
        className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur border-t border-slate-200"
      >
        <div className="grid grid-cols-4">
          {(
            [
              { id: 'stand', label: 'Stand', icon: CarFront },
              { id: 'mytrips', label: 'My Trips', icon: CalendarCheck2, badge: myBookedRides.length },
              { id: 'approvals', label: 'Approve', icon: UserCheck, badge: pendingCountBadge },
              { id: 'profile', label: 'Profile', icon: User },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                aria-current={active ? 'page' : undefined}
                className={`relative flex flex-col items-center justify-center py-2 text-[11px] font-semibold transition-colors cursor-pointer ${active ? 'text-slate-950' : 'text-slate-500 hover:text-slate-800'
                  }`}
              >
                {active && (
                  <span
                    className="absolute top-0 inset-x-6 h-0.5 rounded-b bg-amber-400"
                    aria-hidden="true"
                  />
                )}
                <Icon
                  className={`w-4 h-4 mb-0.5 ${active ? 'text-slate-900' : 'text-slate-400'}`}
                  aria-hidden="true"
                />
                <span>{item.label}</span>
                {'badge' in item && item.badge > 0 && (
                  <span className="absolute top-1 right-5 rounded-full bg-amber-200 px-1.5 text-[10px] font-bold text-slate-900">
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </nav>

      {/* =====================================================================
          MODAL: POST TODAY-ONLY SHARE AUTO RIDE (ZERO-TYPING 3-STEP FLOW)
         ===================================================================== */}
      <ModalDialog
        open={postModalOpen}
        onClose={() => setPostModalOpen(false)}
        title="Start Share Auto Ride"
        subtitle={`Today (${formatStandDayHeader(serverDate)}) • Select route, starts in, and seats`}
      >
        <form method="post" onSubmit={handleCreateRide} className="space-y-4">
          {postRideError && (
            <div
              role="alert"
              className="rounded-xl border border-rose-200 bg-rose-50/70 px-3 py-2 text-xs font-medium text-rose-800"
            >
              {postRideError}
            </div>
          )}

          {/* STEP 1: ROUTE TEMPLATE SELECTION (OR CUSTOM ROUTE) */}
          <fieldset className="space-y-2">
            <div className="flex items-center justify-between">
              <legend className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                <span className="flex items-center justify-center w-4 h-4 rounded-full bg-amber-400 text-slate-950 font-bold text-[10px]">
                  1
                </span>
                <span>Select Route</span>
              </legend>
              <button
                type="button"
                onClick={() => {
                  if (isCustomRoute && rideTemplates.length > 0) {
                    handleSelectTemplate(rideTemplates[0]);
                  } else {
                    handleSelectCustomRoute();
                  }
                }}
                className="text-xs font-semibold text-slate-600 hover:text-slate-900 underline cursor-pointer"
              >
                {isCustomRoute ? '← Choose Template' : '+ Custom Route'}
              </button>
            </div>

            {!isCustomRoute && rideTemplates.length > 0 ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {rideTemplates.slice(0, 3).map((tpl) => {
                  const selected = selectedTemplateId === tpl.id;
                  return (
                    <label
                      key={tpl.id}
                      className={`relative flex items-start gap-3 rounded-xl border p-3 cursor-pointer transition-all ${selected
                          ? 'border-amber-400 bg-slate-900 text-white shadow-xs ring-1 ring-amber-400'
                          : 'border-slate-200 bg-white text-slate-900 hover:border-slate-300 hover:bg-slate-50/80'
                        }`}
                    >
                      <input
                        type="radio"
                        name="route_template"
                        value={tpl.id}
                        checked={selected}
                        onChange={() => handleSelectTemplate(tpl)}
                        className="sr-only"
                      />
                      <div
                        className={`mt-0.5 flex items-center justify-center w-4 h-4 rounded-full border shrink-0 transition-colors ${selected
                            ? 'border-amber-400 bg-amber-400 text-slate-950'
                            : 'border-slate-300 bg-white'
                          }`}
                        aria-hidden="true"
                      >
                        {selected && <span className="w-1.5 h-1.5 rounded-full bg-slate-950" />}
                      </div>

                      <div className="min-w-0 flex-1 space-y-1">
                        <div>
                          <span
                            className={`text-[10px] font-extrabold uppercase tracking-wider block ${selected ? 'text-amber-300' : 'text-amber-600'
                              }`}
                          >
                            To Destination
                          </span>
                          <span className="block text-sm font-bold leading-snug break-words">
                            {tpl.drop_point}
                          </span>
                        </div>

                        <div
                          className={`text-xs leading-normal break-words ${selected ? 'text-slate-300' : 'text-slate-500'
                            }`}
                        >
                          <span className="font-semibold text-[11px]">From:</span> {tpl.pickup_point}
                        </div>
                      </div>
                    </label>
                  );
                })}
              </div>
            ) : (
              <div className="space-y-2.5 rounded-xl border border-slate-200 bg-slate-50/60 p-3">
                <div className="form-field">
                  <label htmlFor="ride-drop" className="block text-xs font-semibold text-slate-700 mb-1">
                    Destination (To) <span aria-hidden="true" className="text-amber-600">*</span>
                  </label>
                  <input
                    id="ride-drop"
                    name="drop_point"
                    type="text"
                    required
                    autoFocus
                    maxLength={140}
                    value={dropPoint}
                    onChange={(e) => setDropPoint(e.target.value)}
                    placeholder="e.g. Local Railway Station / Metro"
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900"
                  />
                </div>

                <div className="form-field">
                  <label htmlFor="ride-pickup" className="block text-xs font-semibold text-slate-700 mb-1">
                    Pickup Point (From) <span aria-hidden="true" className="text-amber-600">*</span>
                  </label>
                  <input
                    id="ride-pickup"
                    name="pickup_point"
                    type="text"
                    required
                    maxLength={140}
                    value={pickupPoint}
                    onChange={(e) => setPickupPoint(e.target.value)}
                    placeholder="e.g. Main Gate 1 Auto Stand"
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900"
                  />
                </div>
              </div>
            )}
          </fieldset>

          {/* STEP 2: STARTS IN (5, 10, 15, 30 MINS OR CUSTOM) */}
          <fieldset className="space-y-1.5">
            <div className="flex items-center justify-between">
              <legend className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                <span className="flex items-center justify-center w-4 h-4 rounded-full bg-amber-400 text-slate-950 font-bold text-[10px]">
                  2
                </span>
                <span>Starts In</span>
              </legend>
              <button
                type="button"
                onClick={() => setIsCustomTime((v) => !v)}
                className="text-xs font-semibold text-slate-600 hover:text-slate-900 underline cursor-pointer"
              >
                {isCustomTime ? '← Quick Presets' : 'Custom Time…'}
              </button>
            </div>

            {!isCustomTime ? (
              <>
                <div className="grid grid-cols-4 gap-1.5">
                  {[5, 10, 15, 30].map((mins) => {
                    const selected = startsInMins === mins;
                    return (
                      <label
                        key={mins}
                        className={`flex flex-col items-center justify-center py-2 px-1 rounded-xl border cursor-pointer transition-colors text-center ${selected
                            ? 'border-slate-900 bg-slate-900 text-white shadow-xs'
                            : 'border-slate-300 bg-white text-slate-700 hover:border-slate-400'
                          }`}
                      >
                        <input
                          type="radio"
                          name="starts_in_choice"
                          value={mins}
                          checked={selected}
                          onChange={() => setStartsInMins(mins)}
                          className="sr-only"
                        />
                        <span className="text-xs font-bold leading-none">{mins} mins</span>
                        {mins === 10 && (
                          <span
                            className={`text-[9px] mt-0.5 uppercase tracking-wider font-semibold ${selected ? 'text-amber-300' : 'text-slate-400'
                              }`}
                          >
                            Popular
                          </span>
                        )}
                      </label>
                    );
                  })}
                </div>
                <p className="text-[11px] text-slate-500 font-medium">
                  {departurePreviewText}
                </p>
              </>
            ) : (
              <div className="grid grid-cols-2 gap-2 pt-1">
                <div>
                  <label htmlFor="ride-start" className="block text-[11px] font-semibold text-slate-700 mb-0.5">
                    Start Time
                  </label>
                  <input
                    id="ride-start"
                    name="start_time"
                    type="time"
                    required
                    value={startTime}
                    onChange={(e) => {
                      const val = e.target.value;
                      setStartTime(val);
                      if (val && (!endTime || endTime <= val)) {
                        const [hh, mm] = val.split(':').map(Number);
                        const totalMins = Math.min(23 * 60 + 59, hh * 60 + mm + 20);
                        const nh = String(Math.floor(totalMins / 60)).padStart(2, '0');
                        const nm = String(totalMins % 60).padStart(2, '0');
                        setEndTime(`${nh}:${nm}`);
                      }
                    }}
                    className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 font-mono"
                  />
                </div>
                <div>
                  <label htmlFor="ride-end" className="block text-[11px] font-semibold text-slate-700 mb-0.5">
                    End Time
                  </label>
                  <input
                    id="ride-end"
                    name="end_time"
                    type="time"
                    required
                    value={endTime}
                    onChange={(e) => setEndTime(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 font-mono"
                  />
                </div>
              </div>
            )}
          </fieldset>

          {/* STEP 3: SEATS AVAILABLE */}
          <fieldset className="space-y-1.5">
            <legend className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
              <span className="flex items-center justify-center w-4 h-4 rounded-full bg-amber-400 text-slate-950 font-bold text-[10px]">
                3
              </span>
              <span>Seats Available</span>
            </legend>
            <div className="grid grid-cols-3 gap-2">
              {[1, 2, 3].map((num) => (
                <label
                  key={num}
                  className={`flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold cursor-pointer transition-colors ${seatsTotal === num
                      ? 'border-slate-900 bg-slate-900 text-white'
                      : 'border-slate-300 bg-white text-slate-700 hover:border-slate-400'
                    }`}
                >
                  <input
                    type="radio"
                    name="seats_total"
                    value={num}
                    checked={seatsTotal === num}
                    onChange={() => setSeatsTotal(num)}
                    className="sr-only"
                  />
                  <span>
                    {num} {num === 1 ? 'Seat' : 'Seats'}
                  </span>
                </label>
              ))}
            </div>
          </fieldset>

          {/* OPTIONAL NOTE (Direct on Custom Route; minimal expandable on Template Route) */}
          {isCustomRoute ? (
            <div className="form-field">
              <label htmlFor="ride-note" className="block text-xs font-semibold text-slate-700 mb-1">
                Optional Note for Neighbours
              </label>
              <input
                id="ride-note"
                name="note"
                type="text"
                maxLength={280}
                value={rideNote}
                onChange={(e) => setRideNote(e.target.value)}
                placeholder="e.g. Waiting near Gate 1 security cabin; splitting meter fare."
                className="w-full rounded-xl border border-slate-300 px-3 py-1.5 text-xs text-slate-900"
              />
            </div>
          ) : (
            <details className="group">
              <summary className="text-[11px] text-slate-500 hover:text-slate-800 cursor-pointer list-none flex items-center gap-1 select-none py-0.5">
                <span className="underline">+ Add note (optional)</span>
              </summary>
              <div className="mt-1.5 form-field">
                <input
                  id="ride-note-tpl"
                  name="note"
                  type="text"
                  maxLength={280}
                  value={rideNote}
                  onChange={(e) => setRideNote(e.target.value)}
                  placeholder="e.g. Waiting near Gate 1 security cabin."
                  className="w-full rounded-xl border border-slate-300 px-3 py-1.5 text-xs text-slate-900"
                />
              </div>
            </details>
          )}

          <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setPostModalOpen(false)}
              className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={postRideBusy || (!dropPoint.trim() && isCustomRoute)}
              className="rounded-xl bg-amber-300 hover:bg-amber-400 text-slate-950 font-bold px-5 py-2 text-xs shadow-xs disabled:opacity-60 cursor-pointer inline-flex items-center gap-1.5"
            >
              <CarFront className="w-3.5 h-3.5 text-slate-900" aria-hidden="true" />
              <span>
                {postRideBusy
                  ? 'Starting Ride…'
                  : startsInMins && !isCustomTime
                    ? `Start Ride (${startsInMins}m)`
                    : 'Start Ride'}
              </span>
            </button>
          </div>
        </form>
      </ModalDialog>

      {/* =====================================================================
          MODAL: CONFIRM SEAT OR RIDE CANCELLATION (CANCEL BUTTON ON LEFT)
         ===================================================================== */}
      <ModalDialog
        open={Boolean(cancelConfirmTarget)}
        onClose={() => setCancelConfirmTarget(null)}
        title={
          cancelConfirmTarget?.mode === 'seat'
            ? 'Cancel Your Booked Seat?'
            : 'Cancel Your Posted Ride?'
        }
        subtitle={
          cancelConfirmTarget
            ? `${cancelConfirmTarget.ride.pickup_point} → ${cancelConfirmTarget.ride.drop_point} (${formatTime12h(
              cancelConfirmTarget.ride.start_time
            )}–${formatTime12h(cancelConfirmTarget.ride.end_time)})`
            : undefined
        }
      >
        {cancelConfirmTarget && (
          <div className="space-y-4 text-xs">
            <div className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 space-y-1 text-slate-700">
              {cancelConfirmTarget.mode === 'seat' ? (
                <p>
                  Cancelling your seat on{' '}
                  <strong>{cancelConfirmTarget.ride.creator.display_name}’s</strong> ride to{' '}
                  <strong>{cancelConfirmTarget.ride.drop_point}</strong> will immediately re-open
                  the seat for other neighbours in the community.
                </p>
              ) : (
                <p>
                  Cancelling your ride to{' '}
                  <strong>{cancelConfirmTarget.ride.drop_point}</strong> will close this auto listing
                  for today
                  {cancelConfirmTarget.ride.seats_taken > 0
                    ? ` and release ${cancelConfirmTarget.ride.seats_taken} booked seat(s)`
                    : ''}
                  .
                </p>
              )}
            </div>

            {cancelConfirmTarget.mode === 'seat' &&
              (cancelConfirmTarget.ride.my_booking?.call_count ?? 0) > 0 && (
                <div className="rounded-xl border border-amber-200 bg-amber-50/70 px-3 py-2 text-amber-900 flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>
                    Note: Since a phone call was already initiated on this booking, cancelling will
                    be logged for community safety review.
                  </span>
                </div>
              )}

            <div className="flex items-center justify-between gap-2 pt-1">
              <button
                type="button"
                disabled={busyRideId === cancelConfirmTarget.ride.id}
                onClick={executeConfirmedCancel}
                className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-semibold text-rose-800 hover:bg-rose-100 disabled:opacity-50 cursor-pointer"
              >
                <span>
                  {busyRideId === cancelConfirmTarget.ride.id
                    ? 'Cancelling…'
                    : cancelConfirmTarget.mode === 'seat'
                      ? 'Yes, Cancel Seat'
                      : 'Yes, Cancel Ride'}
                </span>
              </button>

              <button
                type="button"
                autoFocus
                onClick={() => setCancelConfirmTarget(null)}
                className="rounded-xl bg-slate-800 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-700 cursor-pointer"
              >
                {cancelConfirmTarget.mode === 'seat' ? 'Keep Seat' : 'Keep Ride'}
              </button>
            </div>
          </div>
        )}
      </ModalDialog>

      {/* =====================================================================
          MODAL: CONFIRM NEIGHBOUR APPROVAL WITH MANDATORY DECLARATION CHECKBOX
         ===================================================================== */}
      <ModalDialog
        open={Boolean(approveConfirmTarget)}
        onClose={() => {
          setApproveConfirmTarget(null);
          setApproveDeclarationChecked(false);
        }}
        title={
          approveConfirmTarget
            ? `Approve ${approveConfirmTarget.full_name}?`
            : 'Approve Neighbour?'
        }
        subtitle={
          approveConfirmTarget
            ? `${approveConfirmTarget.community_name} • ${approveConfirmTarget.tower}, Floor ${approveConfirmTarget.floor_number}, Flat ${approveConfirmTarget.flat_number}`
            : undefined
        }
      >
        {approveConfirmTarget && (
          <form onSubmit={executeConfirmedApproveNeighbour} className="space-y-4 text-xs">
            <div className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 space-y-1.5 text-slate-700">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <strong className="text-sm text-slate-900">{approveConfirmTarget.full_name}</strong>
                <span className="font-mono text-[11px] text-teal-800">
                  {approveConfirmTarget.phone_masked}
                </span>
              </div>
              <p className="text-slate-600">
                Residence:{' '}
                <strong>
                  {approveConfirmTarget.tower}, Floor {approveConfirmTarget.floor_number}, Flat{' '}
                  {approveConfirmTarget.flat_number}
                </strong>
              </p>
              {approveConfirmTarget.join_comment && (
                <p className="text-slate-600 italic border-t border-slate-200 pt-1.5 mt-1">
                  “{approveConfirmTarget.join_comment}”
                </p>
              )}
            </div>

            <label
              htmlFor="neighbour-approve-declaration"
              className="flex items-start gap-2.5 rounded-xl border border-amber-300/90 bg-amber-50/70 p-3 text-slate-800 cursor-pointer select-none"
            >
              <input
                id="neighbour-approve-declaration"
                name="declaration_accepted"
                type="checkbox"
                required
                checked={approveDeclarationChecked}
                onChange={(e) => setApproveDeclarationChecked(e.target.checked)}
                className="mt-0.5 shrink-0 cursor-pointer"
              />
              <span className="leading-relaxed font-medium">
                I hereby declare and confirm that I personally know or have verified that{' '}
                <strong>{approveConfirmTarget.full_name}</strong> is a genuine resident of{' '}
                <strong>
                  {approveConfirmTarget.tower}, Flat {approveConfirmTarget.flat_number}
                </strong>{' '}
                in <strong>{approveConfirmTarget.community_name}</strong>, and I take responsibility
                for vouching for their entry into our gated community Auto Stand.
              </span>
            </label>

            <div className="flex items-center justify-between gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  setApproveConfirmTarget(null);
                  setApproveDeclarationChecked(false);
                }}
                className="rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>

              <button
                type="submit"
                disabled={!approveDeclarationChecked || busyApproveId === approveConfirmTarget.id}
                className="inline-flex items-center gap-1.5 rounded-xl bg-slate-800 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-700 disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
              >
                <UserCheck className="w-3.5 h-3.5 text-amber-300" aria-hidden="true" />
                <span>
                  {busyApproveId === approveConfirmTarget.id
                    ? 'Approving…'
                    : 'Confirm & Approve'}
                </span>
              </button>
            </div>
          </form>
        )}
      </ModalDialog>

      {/* =====================================================================
          MODAL: REPORT USER FOR SAFETY REVIEW (MULTIPLE REPORTS -> SUSPECT)
         ===================================================================== */}
      <ModalDialog
        open={Boolean(reportTarget)}
        onClose={() => setReportTarget(null)}
        title={reportTarget ? `Report ${reportTarget.name}` : 'Report User'}
        subtitle="Reports are reviewed by Community Admin. Multiple reports automatically flag an account as Suspect."
      >
        {reportTarget && (
          <form onSubmit={handleSubmitReportUser} className="space-y-3.5 text-xs">
            <fieldset className="space-y-1.5">
              <legend className="font-semibold text-slate-700 mb-1">Reason for Report</legend>
              {REPORT_REASONS.map((reason) => (
                <label
                  key={reason}
                  className={`flex items-center gap-2.5 rounded-xl border px-3 py-2 cursor-pointer transition-colors ${reportReason === reason
                      ? 'border-amber-400 bg-amber-50/70 text-slate-900 font-semibold'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                >
                  <input
                    type="radio"
                    name="report_reason"
                    value={reason}
                    checked={reportReason === reason}
                    onChange={() => setReportReason(reason)}
                  />
                  <span>{reason}</span>
                </label>
              ))}
            </fieldset>

            <div>
              <label htmlFor="report-details" className="block font-semibold text-slate-700 mb-1">
                Additional Details (Optional)
              </label>
              <input
                id="report-details"
                type="text"
                maxLength={300}
                value={reportDetails}
                onChange={(e) => setReportDetails(e.target.value)}
                placeholder="Brief context for Admin safety review…"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs text-slate-900"
              />
            </div>

            <div className="flex items-center justify-between gap-2 pt-1">
              <button
                type="button"
                onClick={() => setReportTarget(null)}
                className="rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={reportBusy}
                className="inline-flex items-center gap-1.5 rounded-xl bg-rose-700 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-800 disabled:opacity-50 cursor-pointer"
              >
                <Flag className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{reportBusy ? 'Submitting…' : 'Submit Report'}</span>
              </button>
            </div>
          </form>
        )}
      </ModalDialog>
    </div>
  );
}
