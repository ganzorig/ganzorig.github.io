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
  // Pure fullscreen holiday card mode: keep only a discreet corner button to restore controls
  if (uiHidden) {
    return (
      <div className="fixed top-4 right-4 sm:top-6 sm:right-6 z-30">
        <button
          id="holiday-show-ui-btn"
          type="button"
          onClick={onToggleHideUi}
          aria-label="Show holiday controls"
          className="holiday-glass-pill rounded-full px-3.5 py-1.5 font-mono text-[11px] tracking-[0.04em] opacity-40 hover:opacity-100 focus-visible:opacity-100"
        >
          Show UI
        </button>
      </div>
    );
  }

  const controlsReady = phase !== 'building';

  return (
    <div className="pointer-events-none fixed inset-0 z-30 flex flex-col justify-between p-4 sm:p-6 md:p-8">
      {/* Top Bar */}
      <header className="flex items-center justify-between gap-3 w-full">
        {/* Top-Left: Return Home link */}
        {onExit ? (
          <button
            id="holiday-back-home-btn"
            type="button"
            onClick={onExit}
            className="holiday-glass-pill pointer-events-auto inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 font-mono text-[11.5px] tracking-[0.03em]"
          >
            <span aria-hidden="true" className="text-[#e2c182]">
              ←
            </span>
            <span>ganzo</span>
          </button>
        ) : (
          <a
            id="holiday-back-home-link"
            href="/"
            className="holiday-glass-pill pointer-events-auto inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 font-mono text-[11.5px] tracking-[0.03em] no-underline"
          >
            <span aria-hidden="true" className="text-[#e2c182]">
              ←
            </span>
            <span>ganzo</span>
          </a>
        )}

        {/* Top-Right: Chimes Toggle, Replay, Clean Mode */}
        <div className="pointer-events-auto flex items-center gap-2">
          <button
            id="holiday-sound-toggle"
            type="button"
            onClick={onToggleSound}
            aria-pressed={soundEnabled}
            aria-label={soundEnabled ? 'Mute holiday chimes' : 'Enable holiday chimes'}
            data-active={soundEnabled}
            className="holiday-glass-pill inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 font-mono text-[11px] tracking-[0.03em]"
          >
            <svg
              width="13"
              height="13"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.75"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
              className={soundEnabled ? 'text-[#e8cb8e]' : 'text-[#f4efe6]/55'}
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
            <span className="hidden sm:inline">Chimes</span>
          </button>

          <button
            id="holiday-replay-btn"
            type="button"
            onClick={onReplay}
            aria-label="Replay orbital build animation"
            className="holiday-glass-pill inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 font-mono text-[11px] tracking-[0.03em]"
          >
            <svg
              width="12"
              height="12"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
              className="text-[#e8cb8e]"
            >
              <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
              <path d="M3 3v5h5" />
            </svg>
            <span className="hidden sm:inline">Replay</span>
          </button>

          <button
            id="holiday-hide-ui-btn"
            type="button"
            onClick={onToggleHideUi}
            aria-label="Hide interface for pure holiday card view"
            className="holiday-glass-pill inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 font-mono text-[11px] tracking-[0.03em]"
          >
            <span>Hide UI</span>
          </button>
        </div>
      </header>

      {/* Bottom Controls: Subtle Interactive Guide + Lighting Mood Switcher + Blizzard Button */}
      <footer
        className={`flex flex-col items-center gap-2.5 w-full transition-opacity duration-700 ${
          controlsReady ? 'opacity-100' : 'opacity-0'
        }`}
      >
        {/* Contextual Interactive Whisper */}
        <div
          className="inline-flex flex-wrap items-center justify-center gap-x-2.5 gap-y-1 rounded-full bg-[#050912]/50 backdrop-blur-md border border-white/8 px-3.5 py-1 font-mono text-[10.5px] sm:text-[11px] tracking-[0.04em] text-[#f4efe6]/78 text-center"
          aria-live="polite"
        >
          {blizzardActive ? (
            <span className="text-[#d9f4ff]">✦ Snow globe gust swirling</span>
          ) : (
            <>
              <span>Drag to orbit</span>
              <span aria-hidden="true" className="opacity-35">
                ·
              </span>
              <span>Click branches to hang a wish</span>
              <span aria-hidden="true" className="hidden sm:inline opacity-35">
                ·
              </span>
              <span className="hidden sm:inline">Hold Space or sky for blizzard</span>
              {wishCount > 0 && (
                <>
                  <span aria-hidden="true" className="opacity-35">
                    ·
                  </span>
                  <span className="text-[#ebd094]">
                    {wishCount} {wishCount === 1 ? 'wish' : 'wishes'} hung
                  </span>
                </>
              )}
            </>
          )}
        </div>

        {/* Lighting Mood Switcher Pill + Hold-for-Gust button */}
        <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-2">
          <div
            role="group"
            aria-label="Lighting mood palette"
            className="holiday-glass-pill inline-flex items-center gap-1 rounded-full p-1"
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
                  aria-pressed={isActive}
                  className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 font-mono text-[11px] tracking-[0.02em] transition-all duration-300 ${
                    isActive
                      ? 'bg-white/15 text-[#fffaf0] shadow-[inset_0_0_0_1px_rgba(235,205,145,0.42)]'
                      : 'text-[#f4efe6]/62 hover:text-[#f4efe6]'
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className="inline-block h-2 w-2 rounded-full"
                    style={{
                      backgroundColor: p.swatch,
                      boxShadow: isActive ? `0 0 8px ${p.swatch}` : 'none',
                    }}
                  />
                  <span>{p.label}</span>
                </button>
              );
            })}
          </div>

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
            data-active={blizzardActive}
            aria-label="Hold to trigger snow globe blizzard swirl"
            className="holiday-glass-pill inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 font-mono text-[11px] tracking-[0.03em]"
          >
            <span aria-hidden="true" className="text-[#b8e8ff]">
              ❄
            </span>
            <span>Swirl</span>
          </button>
        </div>
      </footer>
    </div>
  );
}
