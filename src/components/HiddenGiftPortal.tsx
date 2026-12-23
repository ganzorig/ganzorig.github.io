import { useMemo, useRef, useState } from 'react';

interface HiddenGiftPortalProps {
  ready: boolean;
  onOpenGame: () => void;
  onHoverChange?: (hovering: boolean) => void;
}

const MAX_DODGES = 2;
const DODGE_WHISPERS = ['almost...', 'too slow!', 'unwrap?'] as const;

/**
 * Creative hidden portal tucked close to the "ganzo" wordmark:
 * - Randomly placed just above or to the left of "ganzo" (never overlapping).
 * - Playfully dodges the desktop cursor twice before settling so you can unwrap it!
 * - Suppresses "ganzo" hover physics while interacting with the gift button.
 */
export function HiddenGiftPortal({
  ready,
  onOpenGame,
  onHoverChange,
}: HiddenGiftPortalProps) {
  const [dodgeCount, setDodgeCount] = useState(0);
  const [dodgeOffset, setDodgeOffset] = useState({ x: 0, y: 0 });
  const [showWhisper, setShowWhisper] = useState(false);
  const lastDodgeAtRef = useRef(0);

  const placement = useMemo(() => {
    const placeAbove = Math.random() < 0.65;
    if (placeAbove) {
      const rightPct = 10 + Math.random() * 76;
      const offsetPx = 12 + Math.random() * 20;
      return {
        placeAbove: true,
        style: {
          bottom: `calc(100% + ${offsetPx.toFixed(0)}px)`,
          right: `${rightPct.toFixed(1)}%`,
        } as React.CSSProperties,
      };
    }
    const bottomPct = 24 + Math.random() * 58;
    const offsetPx = 14 + Math.random() * 24;
    return {
      placeAbove: false,
      style: {
        right: `calc(100% + ${offsetPx.toFixed(0)}px)`,
        bottom: `${bottomPct.toFixed(1)}%`,
      } as React.CSSProperties,
    };
  }, []);

  const handlePointerEnter = (e: React.PointerEvent<HTMLButtonElement>) => {
    onHoverChange?.(true);
    setShowWhisper(true);

    // Playfully scoot away a couple of times on desktop mouse hover before letting you catch it
    if (e.pointerType !== 'mouse') return;
    const now = performance.now();
    if (dodgeCount < MAX_DODGES && now - lastDodgeAtRef.current > 240) {
      lastDodgeAtRef.current = now;
      const rect = e.currentTarget.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const awayX = cx - e.clientX >= 0 ? 1 : -1;
      const awayY = cy - e.clientY >= 0 ? 1 : -1;

      const stepX = awayX * (42 + Math.random() * 26);
      // Keep dodging upward/leftward so it never slides down onto "ganzo"
      const stepY = placement.placeAbove
        ? -(22 + Math.random() * 22)
        : awayY * (26 + Math.random() * 22);

      setDodgeOffset((prev) => ({
        x: Math.max(-110, Math.min(80, prev.x + stepX)),
        y: Math.max(-85, Math.min(20, prev.y + stepY)),
      }));
      setDodgeCount((c) => c + 1);
    }
  };

  const handlePointerLeave = () => {
    onHoverChange?.(false);
    setShowWhisper(false);
  };

  const whisperText = DODGE_WHISPERS[Math.min(dodgeCount, DODGE_WHISPERS.length - 1)];

  return (
    <div
      data-gift-portal="true"
      className={`absolute z-30 pointer-events-auto transition-opacity duration-1000 ${
        ready ? 'opacity-100' : 'opacity-0'
      }`}
      style={placement.style}
    >
      <div
        className="transition-transform duration-300 ease-out"
        style={{
          transform: `translate3d(${dodgeOffset.x.toFixed(1)}px, ${dodgeOffset.y.toFixed(1)}px, 0)`,
        }}
      >
        <button
          type="button"
          onClick={onOpenGame}
          onPointerEnter={handlePointerEnter}
          onPointerLeave={handlePointerLeave}
          data-interactive="true"
          data-gift-portal="true"
          data-cursor="magnetic"
          aria-label="Hidden gift game"
          className="group relative flex flex-col items-center justify-center min-w-[44px] min-h-[44px] p-2 focus:outline-none"
        >
          {/* Playful whisper tooltip */}
          <span
            className={`pointer-events-none absolute -top-7 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[10px] font-mono tracking-[0.06em] transition-all duration-300 ${
              showWhisper
                ? 'opacity-100 translate-y-0'
                : 'opacity-0 translate-y-1 group-focus-visible:opacity-100'
            }`}
            style={{
              backgroundColor: 'var(--hud-bg)',
              border: '1px solid var(--border-strong)',
              color: 'var(--accent)',
              backdropFilter: 'blur(8px)',
            }}
          >
            {whisperText}
          </span>

          {/* Tiny minimalist architectural gift box emblem */}
          <span
            className="flex items-center justify-center w-6 h-6 rounded-full opacity-35 transition-all duration-500 group-hover:opacity-100 group-hover:scale-125 group-hover:-rotate-6 group-focus-visible:opacity-100"
            style={{
              backgroundColor: 'var(--bg)',
              boxShadow: '0 0 0 1px var(--border)',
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
              <rect
                x="4"
                y="10"
                width="16"
                height="11"
                rx="1.5"
                stroke="var(--accent)"
                strokeWidth="1.6"
                className="group-hover:stroke-[#EF476F] transition-colors duration-300"
              />
              <rect
                x="3"
                y="7"
                width="18"
                height="3.5"
                rx="1"
                stroke="var(--accent)"
                strokeWidth="1.6"
                className="group-hover:stroke-[#FFBE0B] transition-colors duration-300"
              />
              <path
                d="M12 7V21"
                stroke="var(--accent)"
                strokeWidth="1.6"
                className="group-hover:stroke-[#06D6A0] transition-colors duration-300"
              />
              <path
                d="M12 7C12 7 9.5 3.5 7.5 4.5C5.8 5.3 7.5 7 12 7ZM12 7C12 7 14.5 3.5 16.5 4.5C18.2 5.3 16.5 7 12 7Z"
                stroke="var(--accent)"
                strokeWidth="1.5"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="group-hover:stroke-[#FFBE0B] transition-colors duration-300"
              />
            </svg>
          </span>
        </button>
      </div>
    </div>
  );
}
