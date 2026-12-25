import type { LightingMood } from '../types';
import { MOOD_ORDER, MOOD_PALETTES } from '../palettes';

interface HolidayHudProps {
  mood: LightingMood;
  phase: 'building' | 'finale' | 'interactive';
  soundEnabled: boolean;
  uiHidden: boolean;
  blizzardActive: boolean;
  wishCount: number;
  onSelectMood: (mood: LightingMood) => void;
  onToggleSound: () => void;
  onReplay: () => void;
  onToggleHideUi: () => void;
  onBlizzardPress: (active: boolean) => void;
  onExit?: () => void;
}

export function HolidayHud({
  mood,
  phase,
  soundEnabled,
  uiHidden,
  blizzardActive,
  wishCount,
  onSelectMood,
  onToggleSound,
  onReplay,
  onToggleHideUi,
  onBlizzardPress,
  onExit,
}: HolidayHudProps) {
  // Pure fullscreen holiday card mode: single subtle iOS glass eye icon to restore UI
  if (uiHidden) {
    return (
      <div className="fixed top-4 right-4 sm:top-6 sm:right-6 z-30">
        <button
          id="holiday-show-ui-btn"
          type="button"
          onClick={onToggleHideUi}
          title="Show controls"
          aria-label="Show holiday controls"
          className="ios-glass-capsule ios-glass-capsule-interactive flex h-10 w-10 items-center justify-center rounded-full opacity-45 hover:opacity-100 focus-visible:opacity-100"
        >
          <svg
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.75"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z" />
            <circle cx="12" cy="12" r="3" />
          </svg>
        </button>
      </div>
    );
  }

  const controlsReady = phase !== 'building';
  const backIcon = (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.85"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className="text-white/90"
    >
      <path d="M19 12H5" />
      <path d="m12 19-7-7 7-7" />
    </svg>
  );

  return (
    <div className="pointer-events-none fixed inset-0 z-30 flex flex-col justify-between p-4 sm:p-6 md:p-8">
      {/* Top Bar: iOS Liquid Glass Controls */}
      <header className="flex items-center justify-between gap-3 w-full">
        {onExit ? (
          <button
            id="holiday-back-home-btn"
            type="button"
            onClick={onExit}
            title="Back to ganzo"
            aria-label="Back to ganzo"
            className="ios-glass-capsule ios-glass-capsule-interactive pointer-events-auto flex h-10 w-10 items-center justify-center rounded-full"
          >
            {backIcon}
          </button>
        ) : (
          <a
            id="holiday-back-home-link"
            href="/"
            title="Back to ganzo"
            aria-label="Back to ganzo"
            className="ios-glass-capsule ios-glass-capsule-interactive pointer-events-auto flex h-10 w-10 items-center justify-center rounded-full no-underline"
          >
            {backIcon}
          </a>
        )}

        {/* Unified iOS glass pill: Chimes · Replay · Clean Mode */}
        <div className="ios-glass-capsule pointer-events-auto inline-flex items-center gap-1 rounded-full p-1">
          <button
            id="holiday-sound-toggle"
            type="button"
            onClick={onToggleSound}
            title={soundEnabled ? 'Mute chimes' : 'Enable chimes'}
            aria-pressed={soundEnabled}
            aria-label={soundEnabled ? 'Mute holiday chimes' : 'Enable holiday chimes'}
            data-active={soundEnabled}
            className="ios-glass-icon-btn flex h-8 w-8 items-center justify-center rounded-full"
          >
            <svg
              width="15"
              height="15"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
              {soundEnabled ? (
                <>
                  <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
                  <path d="M19.07 4.93a10 10 0 0 1 0 14.14" />
                </>
              ) : (
                <>
                  <line x1="22" y1="9" x2="16" y2="15" />
                  <line x1="16" y1="9" x2="22" y2="15" />
                </>
              )}
            </svg>
          </button>

          <button
            id="holiday-replay-btn"
            type="button"
            onClick={onReplay}
            title="Replay animation"
            aria-label="Replay orbital build animation"
            className="ios-glass-icon-btn flex h-8 w-8 items-center justify-center rounded-full"
          >
            <svg
              width="14"
              height="14"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.85"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
              <path d="M3 3v5h5" />
            </svg>
          </button>

          <button
            id="holiday-hide-ui-btn"
            type="button"
            onClick={onToggleHideUi}
            title="Hide controls"
            aria-label="Hide interface for pure holiday card view"
            className="ios-glass-icon-btn flex h-8 w-8 items-center justify-center rounded-full"
          >
            <svg
              width="15"
              height="15"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.75"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M9.88 9.88a3 3 0 1 0 4.24 4.24" />
              <path d="M10.73 5.08A10.43 10.43 0 0 1 12 5c7 0 10 7 10 7a13.16 13.16 0 0 1-1.67 2.68" />
              <path d="M6.61 6.61A13.526 13.526 0 0 0 2 12s3 7 10 7a9.74 9.74 0 0 0 5.39-1.61" />
              <line x1="2" y1="2" x2="22" y2="22" />
            </svg>
          </button>
        </div>
      </header>

      {/* Bottom Bar: Single iOS Liquid Glass Dock (3 Mood Dots · Blizzard Icon · Wish Count) */}
      <footer
        className={`flex justify-center w-full transition-opacity duration-700 ${
          controlsReady ? 'opacity-100' : 'opacity-0'
        }`}
      >
        <div className="ios-glass-capsule pointer-events-auto inline-flex items-center gap-1 rounded-full p-1.5">
          <div
            role="group"
            aria-label="Lighting mood palette"
            className="inline-flex items-center gap-0.5"
          >
            {MOOD_ORDER.map((id) => {
              const p = MOOD_PALETTES[id];
              const isActive = mood === id;
              return (
                <button
                  key={id}
                  id={`holiday-mood-${id}`}
                  type="button"
                  onClick={() => onSelectMood(id)}
                  title={p.label}
                  aria-label={p.label}
                  aria-pressed={isActive}
                  data-active={isActive}
                  className="ios-glass-icon-btn flex h-8 w-8 items-center justify-center rounded-full"
                >
                  <span
                    aria-hidden="true"
                    className={`inline-block rounded-full transition-all duration-300 ${
                      isActive ? 'h-3.5 w-3.5 ring-1 ring-white/85' : 'h-2.5 w-2.5 opacity-80'
                    }`}
                    style={{
                      backgroundColor: p.swatch,
                      boxShadow: isActive
                        ? `0 0 12px ${p.swatch}, inset 0 1px 1px rgba(255,255,255,0.6)`
                        : 'inset 0 1px 1px rgba(255,255,255,0.45)',
                    }}
                  />
                </button>
              );
            })}
          </div>

          <span
            aria-hidden="true"
            className="mx-1 inline-block h-4 w-px bg-white/20"
          />

          <button
            id="holiday-blizzard-btn"
            type="button"
            onPointerDown={(e) => {
              e.stopPropagation();
              onBlizzardPress(true);
            }}
            onPointerUp={(e) => {
              e.stopPropagation();
              onBlizzardPress(false);
            }}
            onPointerLeave={() => onBlizzardPress(false)}
            onPointerCancel={() => onBlizzardPress(false)}
            title="Hold for snow globe swirl (or hold Space)"
            aria-label="Hold to trigger snow globe blizzard swirl"
            data-active={blizzardActive}
            className="ios-glass-icon-btn flex h-8 w-8 items-center justify-center rounded-full"
          >
            <span aria-hidden="true" className="text-[14px] leading-none text-[#d2f0ff]">
              ❄
            </span>
          </button>

          {wishCount > 0 && (
            <>
              <span
                aria-hidden="true"
                className="mx-1 inline-block h-4 w-px bg-white/20"
              />
              <span
                aria-live="polite"
                title={`${wishCount} ${wishCount === 1 ? 'wish' : 'wishes'} hung`}
                className="inline-flex items-center gap-1 px-2 font-mono text-[11px] tabular-nums text-[#f6deb0]"
              >
                <span aria-hidden="true">✦</span>
                <span>{wishCount}</span>
              </span>
            </>
          )}
        </div>
      </footer>
    </div>
  );
}
