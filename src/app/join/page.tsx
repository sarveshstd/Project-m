'use client';

import React, { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  ShieldCheck,
  Building2,
  Eye,
  EyeOff,
  AlertTriangle,
  CheckCircle2,
  ArrowLeft,
  Lock,
} from 'lucide-react';
import { api, setCsrfToken } from '@/lib/api';
import { AutoLogo, AutoLineLoader } from '@/components/AutoLogo';
import { ThemeSwitcher } from '@/components/ThemeSwitcher';

function JoinFormInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialToken = searchParams.get('token') ?? '';

  const [inviteToken, setInviteToken] = useState(initialToken);
  const [validating, setValidating] = useState<boolean>(Boolean(initialToken));
  const [inviteValid, setInviteValid] = useState<boolean>(false);
  const [inviteError, setInviteError] = useState<string | null>(null);
  const [inviterName, setInviterName] = useState<string>('');
  const [inviteLabel, setInviteLabel] = useState<string | null>(null);

  // Form fields
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [showPwd, setShowPwd] = useState(false);
  const [communityName, setCommunityName] = useState('');
  const [communityLocked, setCommunityLocked] = useState(false);
  const [tower, setTower] = useState('');
  const [floorNumber, setFloorNumber] = useState('');
  const [flatNumber, setFlatNumber] = useState('');
  const [joinComment, setJoinComment] = useState('');
  const [honeypot, setHoneypot] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const verifyToken = async (tok: string) => {
    const cleaned = tok.trim();
    if (!cleaned) {
      setInviteValid(false);
      setValidating(false);
      return;
    }
    setValidating(true);
    setInviteError(null);
    try {
      const res = await api.validateInvite(cleaned);
      setInviteValid(true);
      setInviterName(res.invite.inviter_name);
      setInviteLabel(res.invite.label);
      if (res.invite.community_name) {
        setCommunityName(res.invite.community_name);
        setCommunityLocked(true);
      }
    } catch (err) {
      setInviteValid(false);
      setInviteError(err instanceof Error ? err.message : 'Invalid or expired invite link.');
    } finally {
      setValidating(false);
    }
  };

  useEffect(() => {
    if (initialToken) {
      setInviteToken(initialToken);
      void verifyToken(initialToken);
    }
  }, [initialToken]);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setSubmitError(null);
    setSubmitting(true);
    try {
      const res = await api.register({
        invite_token: inviteToken.trim(),
        full_name: fullName,
        phone,
        password,
        community_name: communityName,
        tower,
        floor_number: floorNumber,
        flat_number: flatNumber,
        join_comment: joinComment,
        website: honeypot,
      });
      setCsrfToken(res.csrf_token);
      router.push('/');
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Could not complete registration.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-dvh flex flex-col bg-slate-50">
      <div className="auto-stripe" aria-hidden="true" />
      <header className="bg-white border-b border-slate-200">
        <div className="max-w-3xl mx-auto px-4 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <AutoLogo className="w-8 h-8 shrink-0" />
            <div>
              <span className="font-bold text-base text-slate-900 block leading-tight">
                M-ShareAuto
              </span>
              <span className="text-xs text-slate-500">Gated Community Onboarding</span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <ThemeSwitcher />
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
              Sign In
            </Link>
          </div>
        </div>
      </header>

      <main id="main-content" className="flex-1 max-w-xl w-full mx-auto px-4 py-6">
        <div className="rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden">
          <div className="border-b border-slate-100 px-6 py-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <AutoLogo className="w-7 h-7 shrink-0" />
                <span className="text-sm font-extrabold tracking-tight text-slate-900">
                  M-ShareAuto
                </span>
              </div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 border border-amber-200 px-2.5 py-0.5 text-[11px] font-semibold text-amber-900">
                <Building2 className="w-3.5 h-3.5 text-amber-600" aria-hidden="true" />
                Invite-Only Society Portal
              </span>
            </div>
            <h1 className="mt-2.5 text-xl font-bold text-slate-900">Join M-ShareAuto Stand</h1>
            <p className="mt-0.5 text-xs text-slate-500">
              Complete your flat details below so your Admin or a neighbour who knows you can verify your membership.
            </p>
          </div>

          <div className="p-6 space-y-4">
            {validating ? (
              <div className="py-4 flex justify-center">
                <AutoLineLoader label="Verifying society invite link…" />
              </div>
            ) : !inviteValid ? (
              <div className="space-y-4">
                {inviteError && (
                  <div
                    role="alert"
                    className="rounded-xl border border-rose-200 bg-rose-50/70 p-3 text-xs font-medium text-rose-800 flex items-start gap-2"
                  >
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-rose-500" aria-hidden="true" />
                    <span>{inviteError}</span>
                  </div>
                )}

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void verifyToken(inviteToken);
                  }}
                  className="space-y-3"
                >
                  <div className="form-field">
                    <label htmlFor="manual-invite" className="block text-xs font-semibold text-slate-800 mb-1">
                      Enter Community Invite Code
                    </label>
                    <span id="invite-code-hint" className="block text-xs text-slate-500 mb-1.5">
                      Paste the invite token shared by your Society Admin.
                    </span>
                    <input
                      id="manual-invite"
                      name="invite_token"
                      type="text"
                      required
                      spellCheck={false}
                      autoCorrect="off"
                      autoCapitalize="off"
                      aria-describedby="invite-code-hint"
                      value={inviteToken}
                      onChange={(e) => setInviteToken(e.target.value)}
                      placeholder="inv_..."
                      className="w-full rounded-xl border border-slate-400 px-3.5 py-2 font-mono text-sm"
                    />
                  </div>
                  <button
                    type="submit"
                    className="tap-target w-full rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer"
                  >
                    Verify Invite Code
                  </button>
                </form>
              </div>
            ) : (
              <>
                <div className="rounded-xl bg-teal-50/70 border border-teal-200/80 p-3 text-xs space-y-0.5">
                  <p className="font-semibold text-teal-900 flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 text-teal-600 shrink-0" aria-hidden="true" />
                    Official Invite Verified • {communityName}
                  </p>
                  <p className="text-slate-600">
                    Shared by <strong>{inviterName}</strong>
                    {inviteLabel ? ` (${inviteLabel})` : ''}.
                  </p>
                </div>

                {submitError && (
                  <div
                    role="alert"
                    className="rounded-xl border border-rose-200 bg-rose-50/70 p-3 text-xs font-medium text-rose-800 flex items-start gap-2"
                  >
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-rose-500" aria-hidden="true" />
                    <span>{submitError}</span>
                  </div>
                )}

                <form method="post" action="/api/auth.php?action=register" onSubmit={handleSubmit} className="space-y-4">
                  {/* Honeypot field hidden from real users */}
                  <div className="visually-hidden" aria-hidden="true">
                    <label htmlFor="reg-website">Leave blank</label>
                    <input
                      id="reg-website"
                      name="website"
                      type="text"
                      tabIndex={-1}
                      autoComplete="off"
                      value={honeypot}
                      onChange={(e) => setHoneypot(e.target.value)}
                    />
                  </div>

                  {/* Account Identity */}
                  <div className="form-field">
                    <label htmlFor="reg-name" className="block text-xs font-semibold text-slate-800 mb-1">
                      Full Name
                    </label>
                    <input
                      id="reg-name"
                      name="full_name"
                      type="text"
                      required
                      minLength={2}
                      maxLength={120}
                      autoComplete="name"
                      enterKeyHint="next"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="e.g. Sneha Patil"
                      className="w-full rounded-xl border border-slate-400 px-3.5 py-2 text-sm text-slate-900"
                    />
                    <div className="field-error-msg">
                      <span aria-hidden="true">⚠</span> Please enter your full name.
                    </div>
                  </div>

                  <div className="form-field">
                    <label htmlFor="reg-phone" className="block text-xs font-semibold text-slate-800 mb-1">
                      Mobile Number (Masked Everywhere)
                    </label>
                    <span id="reg-phone-hint" className="flex items-center gap-1.5 text-[11px] font-medium text-teal-900 bg-teal-50/70 border border-teal-200/80 rounded-lg px-2.5 py-1 mb-1.5">
                      <Lock className="w-3 h-3 shrink-0 text-teal-600" aria-hidden="true" />
                      Never shown on approval cards or ride feeds. Displayed only as +91 ••••••••XX.
                    </span>
                    <input
                      id="reg-phone"
                      name="phone"
                      type="tel"
                      inputMode="numeric"
                      autoComplete="tel-national"
                      spellCheck={false}
                      required
                      pattern="(?:\+?91[\-\s]?|0)?[6-9]\d{9}"
                      aria-describedby="reg-phone-hint"
                      enterKeyHint="next"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="10-digit mobile number"
                      className="w-full rounded-xl border border-slate-400 px-3.5 py-2 text-sm text-slate-900 font-mono"
                    />
                    <div className="field-error-msg">
                      <span aria-hidden="true">⚠</span> Enter a valid 10-digit Indian mobile number.
                    </div>
                  </div>

                  <div className="form-field">
                    <div className="flex items-center justify-between mb-1">
                      <label htmlFor="reg-password" className="text-xs font-semibold text-slate-800">
                        Create Password
                      </label>
                      <button
                        type="button"
                        aria-pressed={showPwd}
                        onClick={() => setShowPwd((v) => !v)}
                        className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-900 px-1.5 py-0.5 rounded cursor-pointer"
                      >
                        {showPwd ? (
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
                    </div>
                    <span id="reg-pwd-rules" className="block text-xs text-slate-500 mb-1">
                      Minimum 8 characters.
                    </span>
                    <input
                      id="reg-password"
                      name="password"
                      type={showPwd ? 'text' : 'password'}
                      autoComplete="new-password"
                      required
                      minLength={8}
                      maxLength={128}
                      aria-describedby="reg-pwd-rules"
                      enterKeyHint="next"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="w-full rounded-xl border border-slate-400 px-3.5 py-2 text-sm text-slate-900"
                    />
                    <div className="field-error-msg">
                      <span aria-hidden="true">⚠</span> Password must be at least 8 characters.
                    </div>
                  </div>

                  {/* Gated Community Residence Fields */}
                  <fieldset className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-3">
                    <legend className="px-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-600">
                      Residence Details (Shown for Approval)
                    </legend>

                    <div className="form-field">
                      <label htmlFor="reg-community" className="block text-xs font-semibold text-slate-700 mb-1">
                        Community / Society Name
                      </label>
                      <input
                        id="reg-community"
                        name="community_name"
                        type="text"
                        required
                        readOnly={communityLocked}
                        value={communityName}
                        onChange={(e) => setCommunityName(e.target.value)}
                        className={`w-full rounded-xl border px-3 py-2 text-sm font-medium ${
                          communityLocked
                            ? 'border-slate-200 bg-slate-100 text-slate-700'
                            : 'border-slate-400 bg-white text-slate-900'
                        }`}
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      <div className="form-field">
                        <label htmlFor="reg-tower" className="block text-xs font-semibold text-slate-700 mb-1">
                          Tower / Wing
                        </label>
                        <input
                          id="reg-tower"
                          name="tower"
                          type="text"
                          required
                          maxLength={60}
                          enterKeyHint="next"
                          value={tower}
                          onChange={(e) => setTower(e.target.value)}
                          placeholder="e.g. Tower B"
                          className="w-full rounded-xl border border-slate-400 bg-white px-3 py-2 text-sm text-slate-900"
                        />
                        <div className="field-error-msg">Required</div>
                      </div>

                      <div className="form-field">
                        <label htmlFor="reg-floor" className="block text-xs font-semibold text-slate-700 mb-1">
                          Floor
                        </label>
                        <input
                          id="reg-floor"
                          name="floor_number"
                          type="text"
                          required
                          maxLength={30}
                          enterKeyHint="next"
                          value={floorNumber}
                          onChange={(e) => setFloorNumber(e.target.value)}
                          placeholder="e.g. 7"
                          className="w-full rounded-xl border border-slate-400 bg-white px-3 py-2 text-sm text-slate-900"
                        />
                        <div className="field-error-msg">Required</div>
                      </div>

                      <div className="form-field">
                        <label htmlFor="reg-flat" className="block text-xs font-semibold text-slate-700 mb-1">
                          Flat Number
                        </label>
                        <input
                          id="reg-flat"
                          name="flat_number"
                          type="text"
                          required
                          maxLength={40}
                          enterKeyHint="next"
                          value={flatNumber}
                          onChange={(e) => setFlatNumber(e.target.value)}
                          placeholder="e.g. 702"
                          className="w-full rounded-xl border border-slate-400 bg-white px-3 py-2 text-sm text-slate-900"
                        />
                        <div className="field-error-msg">Required</div>
                      </div>
                    </div>

                    <div className="form-field">
                      <label htmlFor="reg-comment" className="block text-xs font-semibold text-slate-700 mb-1">
                        Optional Comment for Approval
                      </label>
                      <span id="reg-comment-hint" className="block text-[11px] text-slate-500 mb-1">
                        Helpful note so your neighbours or Admin recognize you.
                      </span>
                      <textarea
                        id="reg-comment"
                        name="join_comment"
                        rows={2}
                        maxLength={500}
                        aria-describedby="reg-comment-hint"
                        enterKeyHint="done"
                        value={joinComment}
                        onChange={(e) => setJoinComment(e.target.value)}
                        placeholder="e.g. Moved into B-702 last month"
                        className="w-full rounded-xl border border-slate-400 bg-white px-3 py-2 text-sm text-slate-900"
                      />
                    </div>
                  </fieldset>

                  <button
                    type="submit"
                    disabled={submitting}
                    className="tap-target w-full inline-flex items-center justify-center gap-2 rounded-xl bg-slate-800 px-5 py-2.5 text-sm font-semibold text-white hover:bg-slate-700 disabled:opacity-60 cursor-pointer"
                  >
                    <ShieldCheck className="w-4 h-4 text-amber-300" aria-hidden="true" />
                    <span>{submitting ? 'Submitting Request…' : 'Request Community Membership'}</span>
                  </button>
                </form>
              </>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}

export default function JoinPage() {
  return (
    <Suspense
      fallback={
        <main id="main-content" className="min-h-dvh flex items-center justify-center bg-slate-50 text-slate-700">
          <AutoLineLoader label="Loading society invite…" />
        </main>
      }
    >
      <JoinFormInner />
    </Suspense>
  );
}
