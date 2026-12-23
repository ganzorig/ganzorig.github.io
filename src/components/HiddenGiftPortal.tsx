interface HiddenGiftPortalProps {
  ready: boolean;
  onOpenGame: () => void;
}

/**
 * Creative hidden portal on the Home Page:
 * A tiny, minimalist wireframe gift-box emblem nestled discreetly on the bottom-center
 * architectural hairline frame. Quiet at rest; wiggles and blooms into warm holiday
 * color with an "unwrap?" whisper on hover.
 */
export function HiddenGiftPortal({ ready, onOpenGame }: HiddenGiftPortalProps) {
  return (
    <div
      className={`fixed bottom-[7px] sm:bottom-[13px] md:bottom-[16px] left-1/2 -translate-x-1/2 z-30 transition-opacity duration-1000 ${
        ready ? 'opacity-100' : 'opacity-0'
      }`}
    >
      <button
        type="button"
        onClick={onOpenGame}
        data-interactive="true"
        data-cursor="magnetic"
        aria-label="Hidden gift game"
        className="group relative flex flex-col items-center justify-center min-w-[44px] min-h-[44px] p-2 focus:outline-none"
      >
        {/* Whisper tooltip on hover */}
        <span
          className="pointer-events-none absolute -top-7 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[10px] font-mono tracking-[0.06em] opacity-0 translate-y-1 transition-all duration-300 group-hover:opacity-100 group-hover:translate-y-0 group-focus-visible:opacity-100"
          style={{
            backgroundColor: 'var(--hud-bg)',
            border: '1px solid var(--border-strong)',
            color: 'var(--accent)',
            backdropFilter: 'blur(8px)',
          }}
        >
          unwrap?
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
            {/* Gift box body */}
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
            {/* Gift lid */}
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
            {/* Vertical ribbon */}
            <path
              d="M12 7V21"
              stroke="var(--accent)"
              strokeWidth="1.6"
              className="group-hover:stroke-[#06D6A0] transition-colors duration-300"
            />
            {/* Delicate bow loops */}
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
  );
}
