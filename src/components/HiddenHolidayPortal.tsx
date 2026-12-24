import { useState } from 'react';

interface HiddenHolidayPortalProps {
  ready: boolean;
  onOpenHolidays: () => void;
}

/**
 * Quiet, minimalist hidden seasonal portal tucked beneath the vertical
 * Mongolian calligraphy axis on the homepage.
 * Stays whisper-subtle at rest (opacity-30) and blooms into an emerald
 * evergreen + champagne star on hover or keyboard focus.
 */
export function HiddenHolidayPortal({
  ready,
  onOpenHolidays,
}: HiddenHolidayPortalProps) {
  const [hovered, setHovered] = useState(false);

  return (
    <div
      data-holiday-portal="true"
      className={`mt-1 flex justify-center pointer-events-auto transition-opacity duration-1000 ${
        ready ? 'opacity-100' : 'opacity-0'
      }`}
    >
      <button
        id="hidden-holiday-portal-btn"
        type="button"
        onClick={onOpenHolidays}
        onPointerEnter={() => setHovered(true)}
        onPointerLeave={() => setHovered(false)}
        data-interactive="true"
        data-holiday-portal="true"
        data-cursor="magnetic"
        aria-label="Hidden holiday winter tree showcase"
        className="group relative flex flex-col items-center justify-center min-w-[44px] min-h-[44px] p-2 focus:outline-none"
      >
        {/* Subtle winter whisper tooltip */}
        <span
          className={`pointer-events-none absolute left-full ml-2 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[10px] font-mono tracking-[0.06em] transition-all duration-300 ${
            hovered
              ? 'opacity-100 translate-x-0'
              : 'opacity-0 -translate-x-1 group-focus-visible:opacity-100 group-focus-visible:translate-x-0'
          }`}
          style={{
            backgroundColor: 'var(--hud-bg)',
            border: '1px solid var(--border-strong)',
            color: 'var(--accent)',
            backdropFilter: 'blur(8px)',
          }}
        >
          winter night?
        </span>

        {/* Tiny minimalist architectural evergreen + star emblem */}
        <span
          className="flex items-center justify-center w-6 h-6 rounded-full opacity-30 transition-all duration-500 group-hover:opacity-100 group-hover:scale-125 group-focus-visible:opacity-100"
          style={{
            backgroundColor: 'var(--bg)',
            boxShadow: hovered
              ? '0 0 14px rgba(216, 184, 136, 0.35), 0 0 0 1px var(--border-strong)'
              : '0 0 0 1px var(--border)',
          }}
        >
          <svg
            width="13"
            height="13"
            viewBox="0 0 24 24"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            aria-hidden="true"
            className="transition-colors duration-300"
          >
            {/* Tiny crown star */}
            <path
              d="M12 2.5L13 4.8L15.4 5.2L13.6 6.8L14 9.1L12 8L10 9.1L10.4 6.8L8.6 5.2L11 4.8L12 2.5Z"
              stroke="var(--accent)"
              strokeWidth="1.35"
              strokeLinejoin="round"
              className="group-hover:stroke-[#F7D78C] group-hover:fill-[#F7D78C]/40 transition-colors duration-300"
            />
            {/* Tiered minimalist pine silhouette */}
            <path
              d="M12 9L7.5 14.5H10L6.2 19H17.8L14 14.5H16.5L12 9Z"
              stroke="var(--accent)"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="group-hover:stroke-[#2BB89C] transition-colors duration-300"
            />
            <path
              d="M12 19V21.5"
              stroke="var(--accent)"
              strokeWidth="1.5"
              strokeLinecap="round"
              className="group-hover:stroke-[#D8B888] transition-colors duration-300"
            />
          </svg>
        </span>
      </button>
    </div>
  );
}
