'use client';

import React, { useState } from 'react';
import {
  Clock,
  MapPin,
  ArrowRight,
  PhoneCall,
  Users,
  UserCheck,
  CheckCircle2,
  Ban,
  AlertCircle,
  X,
  MessageSquare,
  Sparkles,
  Armchair,
  Flag,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { ShareRide } from '@/lib/api';
import { formatTime12h } from '@/components/AutoLogo';

interface RideCardProps {
  ride: ShareRide;
  isTopLatest?: boolean;
  busyRideId: number | null;
  onBookSeat: (rideId: number) => void;
  onCancelSeat: (rideId: number) => void;
  onCallCreator: (ride: ShareRide) => void;
  onCancelOwnRide: (rideId: number) => void;
  onReportUser?: (targetUser: { id: number; name: string }, rideId: number) => void;
}

export function RideCard({
  ride,
  isTopLatest = false,
  busyRideId,
  onBookSeat,
  onCancelSeat,
  onCallCreator,
  onCancelOwnRide,
  onReportUser,
}: RideCardProps) {
  const [isNoteExpanded, setIsNoteExpanded] = useState(false);

  const isBusy = busyRideId === ride.id;
  const hasMySeat = Boolean(ride.my_booking);
  const isDisabledCard = ride.is_disabled && !hasMySeat;
  const canCancelOwnRide =
    ride.is_mine && (ride.status === 'open' || ride.status === 'full') && !ride.is_disabled;
  const showCancelButton = hasMySeat || canCancelOwnRide;
  const hasPassengersList = ride.is_mine && ride.passengers.length > 0;
  const hasNote = Boolean(ride.note && ride.note.trim().length > 0);

  const creatorInitial = (ride.creator.display_name || 'R').trim().charAt(0).toUpperCase();

  return (
    <article
      aria-label={`Ride from ${ride.pickup_point} to ${ride.drop_point}`}
      className={`rounded-xl border px-3.5 py-3 transition-all ${
        hasMySeat
          ? 'border-amber-200 bg-amber-50/15 shadow-2xs'
          : isDisabledCard
          ? 'border-slate-200/80 bg-slate-50/70 opacity-65'
          : 'border-slate-200/90 bg-white shadow-2xs hover:border-slate-300'
      }`}
    >
      {/* Row 1: Prominent Departure Time (Left) + New Tag & Availability Pill (Right) */}
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 rounded-lg bg-amber-50/80 border border-amber-200/80 px-2.5 py-1 text-[14px] sm:text-[15px] font-bold text-slate-900">
          <Clock className="w-4 h-4 text-amber-600 shrink-0" aria-hidden="true" />
          <span>
            {formatTime12h(ride.start_time)} – {formatTime12h(ride.end_time)}
          </span>
        </span>

        {/* Right Side: New tag + Seat Status Badge */}
        <div className="flex items-center gap-1.5 shrink-0">
          {isTopLatest && !ride.is_disabled && (
            <span
              className="inline-flex items-center gap-0.5 rounded-full bg-amber-50 border border-amber-200/90 px-2 py-0.5 text-[11px] font-semibold text-amber-800"
              title="Latest active ride"
            >
              <Sparkles className="w-3 h-3 text-amber-500 shrink-0" aria-hidden="true" />
              New
            </span>
          )}

          {ride.disable_reason === 'FULL' ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-500">
              <Ban className="w-3 h-3" aria-hidden="true" />
              Full
            </span>
          ) : ride.disable_reason === 'EXPIRED' ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-500">
              Closed
            </span>
          ) : ride.disable_reason === 'CANCELLED' ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-500">
              Cancelled
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 rounded-full bg-teal-50/90 border border-teal-200/80 px-2.5 py-0.5 text-xs font-semibold text-teal-800">
              <Users className="w-3.5 h-3.5 text-teal-600" aria-hidden="true" />
              {ride.seats_remaining} left
            </span>
          )}
        </div>
      </div>

      {/* Row 2: Dedicated Full-Width Route (Mobile & Desktop Legibility) */}
      <div className="mt-2.5 flex items-start gap-2">
        <MapPin className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" aria-hidden="true" />
        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 min-w-0 leading-snug">
          <span className="text-[15px] sm:text-base font-semibold text-slate-800 break-words">
            {ride.pickup_point}
          </span>
          <ArrowRight className="w-3.5 h-3.5 text-slate-400 shrink-0 self-center" aria-hidden="true" />
          <span className="text-[15px] sm:text-base font-bold text-slate-900 break-words">
            {ride.drop_point}
          </span>
        </div>
      </div>

      {/* Row 3: Creator Avatar + Name + Occupancy + Primary Action */}
      <div className="mt-2.5 pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          {/* Creator Avatar + Name (Only Name is shown — no flat/tower/phone) */}
          <span className="inline-flex items-center gap-1.5 text-xs text-slate-700 min-w-0">
            {ride.creator.avatar_url ? (
              <img
                src={ride.creator.avatar_url}
                alt={ride.creator.display_name}
                className="w-5 h-5 rounded-full object-cover border border-slate-200 shrink-0"
              />
            ) : (
              <span
                className="w-5 h-5 rounded-full bg-slate-100 border border-slate-200 text-[10px] font-bold text-slate-600 inline-flex items-center justify-center shrink-0"
                aria-hidden="true"
              >
                {creatorInitial}
              </span>
            )}
            <span className="truncate max-w-[10rem] sm:max-w-[14rem] font-medium text-slate-700">
              {ride.creator.display_name}
            </span>
          </span>

          <span
            className="inline-flex items-center gap-1 font-mono text-xs text-slate-500"
            aria-label={`${ride.seats_taken} of ${ride.seats_total} seats occupied`}
          >
            <Armchair className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden="true" />
            <span>
              {ride.seats_taken}/{ride.seats_total}
            </span>
          </span>

          {/* Subtle Report User Icon Button for non-owners */}
          {!ride.is_mine && onReportUser && ride.creator.id && (
            <button
              type="button"
              onClick={() =>
                onReportUser(
                  { id: ride.creator.id!, name: ride.creator.display_name },
                  ride.id
                )
              }
              title={`Report ${ride.creator.display_name}`}
              aria-label={`Report ${ride.creator.display_name}`}
              className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] text-slate-400 hover:text-rose-600 hover:bg-rose-50/60 transition-colors cursor-pointer"
            >
              <Flag className="w-3 h-3 shrink-0" aria-hidden="true" />
              <span className="hidden sm:inline">Report</span>
            </button>
          )}
        </div>

        {/* Primary Action Controls */}
        <div className="flex items-center gap-1.5 shrink-0 ml-auto">
          {hasMySeat ? (
            <>
              <span className="inline-flex items-center gap-1 rounded-md bg-teal-50 border border-teal-200/70 px-2 py-1 text-[11px] font-medium text-teal-800">
                <CheckCircle2 className="w-3 h-3 text-teal-600 shrink-0" aria-hidden="true" />
                Booked
              </span>
              <button
                type="button"
                disabled={isBusy}
                onClick={() => onCallCreator(ride)}
                aria-label={`Call ${ride.creator.display_name} for ${ride.drop_point} ride`}
                className="inline-flex items-center gap-1 rounded-lg bg-amber-100/90 border border-amber-300/80 px-2.5 py-1 text-xs font-semibold text-slate-800 hover:bg-amber-200/70 disabled:opacity-50 transition-colors cursor-pointer min-h-[30px]"
              >
                <PhoneCall className="w-3 h-3 text-amber-700 shrink-0" aria-hidden="true" />
                <span>Call</span>
              </button>
            </>
          ) : ride.is_mine ? (
            <span className="rounded-md bg-slate-100 px-2 py-1 text-[11px] font-medium text-slate-600">
              Your ride
            </span>
          ) : ride.is_disabled ? (
            <button
              type="button"
              disabled
              className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-400 cursor-not-allowed min-h-[30px]"
            >
              <Ban className="w-3 h-3 shrink-0" aria-hidden="true" />
              <span>
                {ride.disable_reason === 'FULL'
                  ? 'Full'
                  : ride.disable_reason === 'CANCELLED'
                  ? 'Cancelled'
                  : 'Closed'}
              </span>
            </button>
          ) : ride.time_conflict_window ? (
            <span
              className="inline-flex items-center gap-1 rounded-lg bg-amber-50/80 border border-amber-200/70 px-2 py-1 text-[11px] font-medium text-amber-800"
              title={`You already hold a seat at ${ride.time_conflict_window}`}
            >
              <AlertCircle className="w-3 h-3 text-amber-600 shrink-0" aria-hidden="true" />
              <span>Busy ({ride.time_conflict_window})</span>
            </span>
          ) : (
            <button
              type="button"
              disabled={isBusy}
              onClick={() => onBookSeat(ride.id)}
              aria-label={`Take seat to ${ride.drop_point}`}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-800 px-3 py-1 text-xs font-medium text-white hover:bg-slate-700 active:translate-y-px disabled:opacity-50 transition-all cursor-pointer min-h-[30px]"
            >
              <span className="h-1.5 w-1.5 rounded-full bg-amber-300" aria-hidden="true" />
              <span>{isBusy ? 'Booking…' : 'Take seat'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Row 4: Bottom Description (Click to Expand Entire Content) + Right-Aligned Cancel Button */}
      {(hasNote || hasPassengersList || showCancelButton) && (
        <div className="mt-2 pt-2 border-t border-slate-100 flex items-start justify-between gap-2.5 text-xs text-slate-600">
          <div className="min-w-0 flex-1 space-y-1.5">
            {hasNote && (
              <button
                type="button"
                onClick={() => setIsNoteExpanded((prev) => !prev)}
                aria-expanded={isNoteExpanded}
                title={
                  isNoteExpanded
                    ? 'Click to collapse ride description'
                    : 'Click to view full ride description'
                }
                className="group w-full text-left flex items-start gap-1.5 rounded-lg px-1.5 py-1 -mx-1.5 hover:bg-slate-50 transition-colors cursor-pointer"
              >
                <MessageSquare
                  className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5"
                  aria-hidden="true"
                />
                <span
                  className={`min-w-0 flex-1 leading-relaxed ${
                    isNoteExpanded
                      ? 'whitespace-pre-wrap break-words text-slate-800 font-medium'
                      : 'truncate text-slate-600'
                  }`}
                >
                  {ride.note}
                </span>
                <span className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-slate-400 group-hover:text-slate-700 shrink-0 mt-0.5">
                  {isNoteExpanded ? (
                    <>
                      <span>Less</span>
                      <ChevronUp className="w-3 h-3" aria-hidden="true" />
                    </>
                  ) : (
                    <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                </span>
              </button>
            )}

            {hasPassengersList && (
              <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-teal-800 font-medium">
                <UserCheck className="w-3 h-3 text-teal-600 shrink-0" aria-hidden="true" />
                <span>Joined:</span>
                {ride.passengers.map((p) => (
                  <span
                    key={p.booking_id}
                    className="inline-flex items-center gap-1 rounded bg-teal-50/80 border border-teal-200/60 px-1.5 py-0.5 text-[11px] text-teal-900"
                  >
                    <span>{p.full_name}</span>
                    {onReportUser && p.user_id && (
                      <button
                        type="button"
                        onClick={() => onReportUser({ id: p.user_id!, name: p.full_name }, ride.id)}
                        title={`Report ${p.full_name}`}
                        aria-label={`Report ${p.full_name}`}
                        className="text-slate-400 hover:text-rose-600 transition-colors cursor-pointer"
                      >
                        <Flag className="w-2.5 h-2.5" aria-hidden="true" />
                      </button>
                    )}
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* Cancel Button Below & Right-Aligned with the Description */}
          {showCancelButton && (
            <div className="shrink-0 ml-auto self-end">
              {hasMySeat ? (
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => onCancelSeat(ride.id)}
                  aria-label={`Cancel seat on ${ride.drop_point} ride`}
                  className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50/60 px-2.5 py-1 text-xs font-medium text-rose-700 hover:bg-rose-100/70 disabled:opacity-50 transition-colors cursor-pointer min-h-[28px]"
                >
                  <X className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>Cancel</span>
                </button>
              ) : (
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => onCancelOwnRide(ride.id)}
                  aria-label={`Cancel ride to ${ride.drop_point}`}
                  className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50/60 px-2.5 py-1 text-xs font-medium text-rose-700 hover:bg-rose-100/70 disabled:opacity-50 transition-colors cursor-pointer min-h-[28px]"
                >
                  <X className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>Cancel</span>
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </article>
  );
}
