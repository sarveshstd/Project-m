import React from 'react';

export function AutoLogo({ className = 'w-10 h-10' }: { className?: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 120 120"
      className={className}
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
    >
      {/* M-ShareAuto Rounded Gold-Bordered Emblem */}
      <rect
        x="4"
        y="4"
        width="112"
        height="112"
        rx="26"
        fill="#18181B"
        stroke="#EAB308"
        strokeWidth="3.5"
      />
      {/* Subtle Gated Society Skyline & Gate */}
      <g stroke="#85682A" strokeWidth="1.5" opacity="0.55">
        <path d="M16 54V30H34V54" />
        <path d="M38 54V22H58V54" />
        <path d="M64 54V26H82V54" />
        <path d="M86 54V32H104V54" />
        {/* Society Gate */}
        <path d="M51 55V46C51 43 69 43 69 46V55" stroke="#A17C2F" strokeWidth="1.8" />
      </g>
      {/* Dashed Golden Route Curve */}
      <path
        d="M60 56 C62 60, 88 57, 90 69 C92 79, 82 84, 74 84"
        stroke="#FACC15"
        strokeWidth="2"
        strokeLinecap="round"
        strokeDasharray="3.5 3.5"
      />
      {/* Front-Facing Auto Rickshaw */}
      {/* Side Mirrors */}
      <path d="M37 70 C33 70, 32 66, 32 64" stroke="#FACC15" strokeWidth="2.2" strokeLinecap="round" />
      <circle cx="31.5" cy="63" r="2.5" stroke="#FACC15" strokeWidth="2" fill="#18181B" />
      <path d="M83 70 C87 70, 88 66, 88 64" stroke="#FACC15" strokeWidth="2.2" strokeLinecap="round" />
      <circle cx="88.5" cy="63" r="2.5" stroke="#FACC15" strokeWidth="2" fill="#18181B" />

      {/* Yellow Canopy Arch */}
      <path
        d="M38 77 L40 59 C41 53, 46 50, 60 50 C74 50, 79 53, 80 59 L82 77 Z"
        fill="#18181B"
        stroke="#FACC15"
        strokeWidth="2.6"
        strokeLinejoin="round"
      />
      {/* Windshield Frame & Warm Interior Glow */}
      <rect
        x="43"
        y="56"
        width="34"
        height="16"
        rx="4"
        fill="#CA8A04"
        fillOpacity="0.32"
        stroke="#FACC15"
        strokeWidth="2.2"
      />
      <line x1="51" y1="56" x2="51" y2="72" stroke="#FACC15" strokeWidth="1.8" />
      <line x1="69" y1="56" x2="69" y2="72" stroke="#FACC15" strokeWidth="1.8" />
      {/* White Wiper */}
      <line x1="59" y1="73" x2="66" y2="62" stroke="#FFFFFF" strokeWidth="2.2" strokeLinecap="round" />

      {/* Rear Side Fenders & Wheels */}
      <rect x="37" y="92" width="6" height="10" rx="2.5" stroke="#FFFFFF" strokeWidth="2.2" fill="#18181B" />
      <rect x="77" y="92" width="6" height="10" rx="2.5" stroke="#FFFFFF" strokeWidth="2.2" fill="#18181B" />
      <path d="M36 86 C34 86, 34 94, 37 94" stroke="#FACC15" strokeWidth="2.2" strokeLinecap="round" />
      <path d="M84 86 C86 86, 86 94, 83 94" stroke="#FACC15" strokeWidth="2.2" strokeLinecap="round" />

      {/* White Lower Body Shell */}
      <path
        d="M38 77 H82 L79 95 C78.5 97, 77 98, 74 98 H46 C43 98, 41.5 97, 41 95 L38 77 Z"
        fill="#18181B"
        stroke="#FFFFFF"
        strokeWidth="2.6"
        strokeLinejoin="round"
      />
      {/* Headlights */}
      <rect x="42" y="81" width="6" height="3.5" rx="1.75" fill="#FACC15" />
      <rect x="72" y="81" width="6" height="3.5" rx="1.75" fill="#FACC15" />

      {/* Center Front Mudguard & Wheel */}
      <rect x="57" y="95" width="6" height="12" rx="3" stroke="#FFFFFF" strokeWidth="2.4" fill="#18181B" />
      <path
        d="M53 96 C54 84, 56 80, 60 80 C64 80, 66 84, 67 96 Z"
        fill="#18181B"
        stroke="#FACC15"
        strokeWidth="2.2"
        strokeLinejoin="round"
      />
      <circle cx="60" cy="89" r="2.6" stroke="#FACC15" strokeWidth="2" fill="#18181B" />
      <path d="M53 96 C55 92, 65 92, 67 96" stroke="#FACC15" strokeWidth="2" />
    </svg>
  );
}

/**
 * Moving front-facing line-diagram Auto Rickshaw loader matching the M-ShareAuto emblem
 * (Gated society skyline + gate, animated dashed golden path, and moving front-facing auto with sweeping wiper & glowing headlights).
 */
export function AutoLineLoader({ label = 'Loading M-ShareAuto…' }: { label?: string }) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="flex flex-col items-center justify-center gap-3.5 p-6 text-center"
    >
      <div className="relative w-44 h-44 sm:w-48 sm:h-48 flex items-center justify-center">
        <svg
          aria-hidden="true"
          viewBox="0 0 200 200"
          className="w-full h-full drop-shadow-md"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          <defs>
            <radialGradient id="mshareWindshieldGlow" cx="50%" cy="42%" r="55%">
              <stop offset="0%" stopColor="#FACC15" stopOpacity="0.85" />
              <stop offset="55%" stopColor="#CA8A04" stopOpacity="0.38" />
              <stop offset="100%" stopColor="#18181B" stopOpacity="0" />
            </radialGradient>
            <radialGradient id="mshareHeadlightGlow" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#FDE047" stopOpacity="0.7" />
              <stop offset="100%" stopColor="#FACC15" stopOpacity="0" />
            </radialGradient>
            <clipPath id="mshareEmblemClip">
              <rect x="10" y="10" width="180" height="180" rx="42" />
            </clipPath>
          </defs>

          {/* Dark Rounded-Square Emblem Background */}
          <rect x="10" y="10" width="180" height="180" rx="42" fill="#18181B" />

          <g clipPath="url(#mshareEmblemClip)">
            {/* Upper Background Gated-Community Skyline (Subtle Gold & Slate Line Art) */}
            <g stroke="#785F27" strokeWidth="1.25" opacity="0.65">
              {/* Left Towers */}
              <rect x="12" y="50" width="22" height="62" fill="#18181B" />
              <rect x="34" y="34" width="26" height="54" fill="#18181B" />
              <rect x="40" y="42" width="6" height="40" />
              <rect x="50" y="42" width="6" height="40" />
              {/* Center Towers */}
              <path d="M64 86V44L78 39V86" fill="#18181B" />
              <rect x="86" y="30" width="26" height="56" fill="#18181B" />
              <rect x="82" y="52" width="22" height="34" fill="#18181B" />
              {/* Center Tower Windows */}
              <rect x="90" y="36" width="3.5" height="3.5" />
              <rect x="96" y="36" width="3.5" height="3.5" />
              <rect x="102" y="36" width="3.5" height="3.5" />
              <rect x="90" y="43" width="3.5" height="3.5" />
              <rect x="96" y="43" width="3.5" height="3.5" />
              <rect x="102" y="43" width="3.5" height="3.5" />
              {/* Right Towers */}
              <rect x="126" y="36" width="28" height="52" fill="#18181B" />
              <rect x="132" y="44" width="7" height="38" />
              <rect x="143" y="44" width="7" height="38" />
              <rect x="158" y="46" width="28" height="66" fill="#18181B" />
              {/* Lower Foreground Corner Buildings */}
              <rect x="12" y="126" width="34" height="64" fill="#18181B" opacity="0.75" />
              <rect x="152" y="128" width="36" height="62" fill="#18181B" opacity="0.75" />
              <line x1="12" y1="86" x2="188" y2="86" stroke="#52525B" strokeWidth="1.2" />
            </g>

            {/* Gated Community Entrance Gate in Center Background */}
            <g stroke="#8C6D2E" strokeWidth="1.4" fill="#18181B">
              <rect x="90" y="80" width="3" height="11" rx="1" />
              <rect x="107" y="80" width="3" height="11" rx="1" />
              <path d="M93 91V83C93 79.5 107 79.5 107 83V91Z" />
              <line x1="96.5" y1="81" x2="96.5" y2="91" strokeWidth="1" />
              <line x1="100" y1="80.5" x2="100" y2="91" strokeWidth="1" />
              <line x1="103.5" y1="81" x2="103.5" y2="91" strokeWidth="1" />
            </g>

            {/* Winding Dashed Gold Route Line from Gate to Auto */}
            <path
              d="M100 93 C100 97, 114 96, 126 97 C139 98, 146 108, 145 120 C144 131, 134 136, 124 136"
              stroke="#EAB308"
              strokeWidth="2.4"
              strokeLinecap="round"
              strokeDasharray="5 6"
              className="auto-loader-road"
            />

            {/* Animated Front-Facing Auto Rickshaw */}
            <g className="auto-loader-cab">
              {/* Left & Right Side Mirrors */}
              <path
                d="M77 124 C73 123, 71 119, 71 116"
                stroke="#FACC15"
                strokeWidth="2.4"
                strokeLinecap="round"
              />
              <circle cx="71" cy="114.5" r="3.2" fill="#18181B" stroke="#FACC15" strokeWidth="2.2" />
              <path
                d="M123 124 C127 123, 129 119, 129 116"
                stroke="#FACC15"
                strokeWidth="2.4"
                strokeLinecap="round"
              />
              <circle cx="129" cy="114.5" r="3.2" fill="#18181B" stroke="#FACC15" strokeWidth="2.2" />

              {/* Outer & Inner Yellow Canopy Arch */}
              <path
                d="M76 135 L79 110 C80 103, 86 100, 100 100 C114 100, 120 103, 121 110 L124 135 Z"
                fill="#18181B"
                stroke="#FACC15"
                strokeWidth="2.6"
                strokeLinejoin="round"
              />
              <path
                d="M79 114 C81 107, 87 104.5, 100 104.5 C113 104.5, 119 107, 121 114"
                stroke="#FACC15"
                strokeWidth="2.2"
                strokeLinecap="round"
              />

              {/* Windshield Glow + 3-Pane Frame */}
              <rect
                x="81"
                y="109"
                width="38"
                height="21"
                rx="5"
                fill="url(#mshareWindshieldGlow)"
                className="auto-loader-glow"
              />
              <path
                d="M83 110 H117 C118.5 110, 119.5 111.5, 120 113.5 L121 127 C121 128.5, 119.8 129.5, 118 129.5 H82 C80.2 129.5, 79 128.5, 79 127 L80 113.5 C80.5 111.5, 81.5 110, 83 110 Z"
                stroke="#FACC15"
                strokeWidth="2.4"
                strokeLinejoin="round"
              />
              <line x1="89" y1="110.5" x2="89" y2="129" stroke="#FACC15" strokeWidth="2" />
              <line x1="111" y1="110.5" x2="111" y2="129" stroke="#FACC15" strokeWidth="2" />

              {/* Sweeping White Windshield Wiper */}
              <line
                x1="100"
                y1="131"
                x2="109"
                y2="116"
                stroke="#FFFFFF"
                strokeWidth="2.6"
                strokeLinecap="round"
                className="auto-loader-wiper"
              />

              {/* Rear Left & Right Fenders + Wheels */}
              <rect
                x="75"
                y="156"
                width="7"
                height="13"
                rx="3.2"
                fill="#18181B"
                stroke="#FFFFFF"
                strokeWidth="2.5"
              />
              <rect
                x="118"
                y="156"
                width="7"
                height="13"
                rx="3.2"
                fill="#18181B"
                stroke="#FFFFFF"
                strokeWidth="2.5"
              />
              <path
                d="M76 147 C73 147, 73 158, 76 158"
                stroke="#FACC15"
                strokeWidth="2.4"
                strokeLinecap="round"
              />
              <path
                d="M124 147 C127 147, 127 158, 124 158"
                stroke="#FACC15"
                strokeWidth="2.4"
                strokeLinecap="round"
              />

              {/* White Lower Body Shell */}
              <path
                d="M76 135 H124 L120.5 159 C120 161.5, 118 163, 115 163 H85 C82 163, 80 161.5, 79.5 159 L76 135 Z"
                fill="#18181B"
                stroke="#FFFFFF"
                strokeWidth="2.6"
                strokeLinejoin="round"
              />

              {/* Warm Headlight Glows + Headlight Pills */}
              <circle
                cx="83"
                cy="143"
                r="10"
                fill="url(#mshareHeadlightGlow)"
                className="auto-loader-glow"
              />
              <circle
                cx="117"
                cy="143"
                r="10"
                fill="url(#mshareHeadlightGlow)"
                className="auto-loader-glow"
              />
              <rect x="79.5" y="140.5" width="7" height="4" rx="2" fill="#FACC15" />
              <rect x="113.5" y="140.5" width="7" height="4" rx="2" fill="#FACC15" />

              {/* Center Front Wheel */}
              <rect
                x="96.2"
                y="159"
                width="7.6"
                height="15"
                rx="3.8"
                fill="#18181B"
                stroke="#FFFFFF"
                strokeWidth="2.6"
              />

              {/* Center Nose Cone & Front Mudguard */}
              <path
                d="M92.5 159 C94 143, 95.8 138, 100 138 C104.2 138, 106 143, 107.5 159 Z"
                fill="#18181B"
                stroke="#FACC15"
                strokeWidth="2.3"
                strokeLinejoin="round"
              />
              <circle cx="100" cy="151" r="3.4" fill="#18181B" stroke="#FACC15" strokeWidth="2.2" />
              <path
                d="M92.5 159 C95 154, 105 154, 107.5 159"
                stroke="#FACC15"
                strokeWidth="2.2"
                strokeLinecap="round"
              />
            </g>
          </g>

          {/* Outer Gold Rounded Border */}
          <rect
            x="10"
            y="10"
            width="180"
            height="180"
            rx="42"
            stroke="#EAB308"
            strokeWidth="3.5"
          />
        </svg>
      </div>
      <p className="text-xs font-semibold tracking-wide text-slate-600">{label}</p>
    </div>
  );
}

const MONTHS_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

const WEEKDAYS_LONG = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
];

/**
 * Formats a YYYY-MM-DD date string or Date as:
 * "Weekday - dd MMM YYYY" (e.g., "Sunday - 08 Nov 2026")
 */
export function formatStandDayHeader(dateStr: string | null | undefined): string {
  let d: Date;
  if (dateStr && /^\d{4}-\d{2}-\d{2}$/.test(dateStr.trim())) {
    const [y, m, day] = dateStr.trim().split('-').map(Number);
    d = new Date(y, m - 1, day);
  } else if (dateStr) {
    const parsed = new Date(dateStr);
    d = Number.isNaN(parsed.getTime()) ? new Date() : parsed;
  } else {
    d = new Date();
  }
  const weekday = WEEKDAYS_LONG[d.getDay()];
  const dd = String(d.getDate()).padStart(2, '0');
  const mmm = MONTHS_SHORT[d.getMonth()];
  const yyyy = d.getFullYear();
  return `${weekday} - ${dd} ${mmm} ${yyyy}`;
}

export function formatTime12h(hhmm: string): string {
  const parts = hhmm.split(':');
  if (parts.length < 2) return hhmm;
  const h24 = parseInt(parts[0], 10);
  const mins = parts[1];
  if (Number.isNaN(h24)) return hhmm;
  const period = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${mins} ${period}`;
}

export function formatTimestampShort(ts: string | null | undefined): string {
  if (!ts) return '—';
  const iso = ts.includes('T') ? ts : ts.replace(' ', 'T');
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return ts;
  return new Intl.DateTimeFormat('en-IN', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  }).format(d);
}

