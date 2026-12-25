import type { ThemeMode } from '../hooks/useThemeTransition';

interface HudOverlayProps {
  theme: ThemeMode;
  solsticeEnabled: boolean;
  hintDismissed: boolean;
  zeroGravity: boolean;
  chaosMessage: string;
  ready: boolean;
  onToggleTheme: (origin?: { x: number; y: number }) => void;
  onToggleSolstice: () => void;
  onRestoreGravity: () => void;
}

export function HudOverlay({
  theme,
  solsticeEnabled,
  hintDismissed,
  zeroGravity,
  chaosMessage,
  ready,
  onToggleTheme,
  onToggleSolstice,
  onRestoreGravity,
}: HudOverlayProps) {
  const handleThemeClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    onToggleTheme({
      x: rect.left + rect.width / 2,
      y: rect.top + rect.height / 2,
    });
  };

  return (
    <div
      className={`fixed inset-0 z-30 pointer-events-none flex flex-col justify-between p-5 sm:p-8 md:p-10 transition-opacity duration-1000 ${
        ready ? 'opacity-100' : 'opacity-0'
      }`}
    >
      {/* Top Corner HUD */}
      <header className="flex items-start justify-end gap-4 w-full">
        {/* Top-Right: Solstice Ambience Toggle + Theme Switcher */}
        <div className="flex items-center gap-2 sm:gap-2.5 pointer-events-auto">
          <button
            type="button"
            onClick={onToggleSolstice}
            data-interactive="true"
            data-cursor="magnetic"
            aria-pressed={solsticeEnabled}
            aria-label={`Toggle Solstice ambience, currently ${solsticeEnabled ? 'on' : 'off'}`}
            className="hud-pill inline-flex items-center gap-2 rounded-full px-3.5 py-1.5"
          >
            <span
              className="text-[12px] leading-none transition-transform duration-500"
              style={{
                color: solsticeEnabled ? 'var(--accent)' : 'var(--ink-subtle)',
                transform: solsticeEnabled ? 'rotate(0deg)' : 'rotate(45deg)',
              }}
              aria-hidden="true"
            >
              ❄
            </span>
            <span className="hidden sm:inline" style={{ color: 'var(--ink-muted)' }}>
              Solstice:
            </span>
            <span style={{ color: solsticeEnabled ? 'var(--ink)' : 'var(--ink-muted)' }}>
              {solsticeEnabled ? 'On' : 'Off'}
            </span>
          </button>

          <button
            type="button"
            onClick={handleThemeClick}
            data-interactive="true"
            data-cursor="magnetic"
            aria-label={`Switch to ${theme === 'dark' ? 'Frost light' : 'Obsidian dark'} theme`}
            className="hud-pill inline-flex items-center gap-2 rounded-full px-3.5 py-1.5"
          >
            <span
              className="inline-block w-2.5 h-2.5 rounded-full border transition-colors duration-500"
              style={{
                borderColor: 'var(--accent)',
                backgroundColor: theme === 'dark' ? 'transparent' : 'var(--accent)',
              }}
              aria-hidden="true"
            />
            <span>{theme === 'dark' ? 'Obsidian' : 'Frost'}</span>
          </button>
        </div>
      </header>

      {/* Bottom Corner HUD */}
      <footer className="flex items-end justify-between gap-4 w-full">
        {/* Bottom-Left: Interactive Canvas Hint OR Deadpan Zero-Gravity Whisper */}
        {zeroGravity ? (
          <div className="pointer-events-auto flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={onRestoreGravity}
              data-interactive="true"
              data-cursor="magnetic"
              className="hud-pill inline-flex items-center gap-1.5 rounded-full px-3 py-1"
            >
              <span aria-hidden="true" style={{ color: 'var(--accent)' }}>
                ↺
              </span>
              <span>restore gravity</span>
            </button>
            <span
              className="text-[11px] tracking-[0.03em] transition-opacity duration-500"
              style={{ color: 'var(--ink-muted)' }}
              aria-live="polite"
            >
              {chaosMessage}
            </span>
          </div>
        ) : (
          <div
            className={`inline-flex items-center gap-2 text-[11px] tracking-[0.04em] transition-opacity duration-1000 ${
              hintDismissed ? 'opacity-0' : 'opacity-100'
            }`}
            style={{ color: 'var(--ink-muted)' }}
            aria-live="polite"
          >
            <span
              className="inline-block w-3 h-px"
              style={{ backgroundColor: 'var(--accent)' }}
            />
            <span>Hold canvas to crystallize</span>
          </div>
        )}

        {/* Bottom-Right: Quiet, understated GitHub link */}
        <a
          href="https://github.com/ganzorig"
          target="_blank"
          rel="noopener noreferrer"
          data-interactive="true"
          data-cursor="magnetic"
          className="pointer-events-auto inline-flex items-center gap-1 px-1.5 py-1 text-[10.5px] tracking-[0.04em] no-underline opacity-25 transition-opacity duration-500 hover:opacity-75 focus-visible:opacity-80 focus-visible:outline-none"
          style={{ color: 'var(--ink-muted)' }}
        >
          <span>GitHub</span>
          <span aria-hidden="true">↗</span>
        </a>
      </footer>
    </div>
  );
}
