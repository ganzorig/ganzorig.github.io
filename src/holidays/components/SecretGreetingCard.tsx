import { useEffect } from 'react';
import type { SecretOrnamentId } from '../types';

interface SecretGreetingCardProps {
  activeId: SecretOrnamentId | null;
  foundIds: SecretOrnamentId[];
  isChristmas: boolean;
  onClose: () => void;
}

const GREETINGS: Record<
  SecretOrnamentId,
  {
    name: string;
    accent: string;
    symbol: string;
    holidayNote: string;
    christmasNote: string;
  }
> = {
  ella: {
    name: 'Ella',
    accent: '#f4b6c2',
    symbol: '✦',
    holidayNote:
      'You found my hidden ornament! Wishing you sparkling snow, warm cocoa, and the coziest holiday magic.',
    christmasNote:
      'You found my hidden ornament! Merry Christmas — wishing you sparkling lights, laughter, and the brightest holiday ever.',
  },
  amelia: {
    name: 'Amelia',
    accent: '#9ee6f5',
    symbol: '❄',
    holidayNote:
      'You spotted my secret ornament! Sending you big warm hugs, starry winter nights, and sweet holiday wishes.',
    christmasNote:
      'You spotted my secret ornament! Merry Christmas — sending you big warm hugs, twinkling stars, and endless holiday joy.',
  },
};

export function SecretGreetingCard({
  activeId,
  foundIds,
  isChristmas,
  onClose,
}: SecretGreetingCardProps) {
  useEffect(() => {
    if (!activeId) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeId, onClose]);

  if (!activeId) return null;

  const entry = GREETINGS[activeId];
  const message = isChristmas ? entry.christmasNote : entry.holidayNote;
  const bothFound = foundIds.length >= 2;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="secret-greeting-title"
      onClick={onClose}
      className="fixed inset-0 z-40 flex items-center justify-center p-5 bg-black/35 backdrop-blur-[3px] animate-[fadeIn_0.28s_ease-out]"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="ios-glass-capsule relative w-full max-w-sm rounded-[28px] p-6 sm:p-7 text-center"
      >
        {/* Close button */}
        <button
          id="secret-greeting-close-btn"
          type="button"
          onClick={onClose}
          title="Close greeting"
          aria-label="Close greeting"
          className="ios-glass-icon-btn absolute top-4 right-4 flex h-8 w-8 items-center justify-center rounded-full"
        >
          <svg
            width="14"
            height="14"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <line x1="18" y1="6" x2="6" y2="18" />
            <line x1="6" y1="6" x2="18" y2="18" />
          </svg>
        </button>

        {/* Ornament emblem */}
        <div
          className="mx-auto mb-3.5 flex h-12 w-12 items-center justify-center rounded-full"
          style={{
            background: `radial-gradient(circle, ${entry.accent}38 0%, rgba(255,255,255,0.06) 72%)`,
            boxShadow: `0 0 24px ${entry.accent}44, inset 0 1px 0 rgba(255,255,255,0.45)`,
            border: `1px solid ${entry.accent}66`,
          }}
        >
          <span
            aria-hidden="true"
            className="text-xl leading-none"
            style={{ color: entry.accent }}
          >
            {entry.symbol}
          </span>
        </div>

        {/* Sender title */}
        <h2
          id="secret-greeting-title"
          className="m-0 font-display italic font-light tracking-[-0.02em] text-3xl sm:text-[34px]"
          style={{
            color: '#fffaf0',
            textShadow: `0 0 22px ${entry.accent}55`,
          }}
        >
          From {entry.name}
        </h2>

        {/* Personal greeting */}
        <p className="mt-3.5 mb-0 text-[13.5px] sm:text-[14px] leading-relaxed font-sans text-white/88">
          {message}
        </p>

        <p
          className="mt-3 mb-0 font-display italic text-[17px]"
          style={{ color: entry.accent }}
        >
          — Love, {entry.name}
        </p>

        {/* Subtle hidden ornament discovery progress */}
        <div className="mt-5 pt-4 border-t border-white/15 flex items-center justify-center gap-2 font-mono text-[10.5px] tracking-[0.06em] text-white/60">
          {(['ella', 'amelia'] as SecretOrnamentId[]).map((id) => {
            const discovered = foundIds.includes(id);
            const dotColor = GREETINGS[id].accent;
            return (
              <span
                key={id}
                className="inline-block h-2 w-2 rounded-full transition-all duration-300"
                style={{
                  backgroundColor: discovered ? dotColor : 'rgba(255,255,255,0.2)',
                  boxShadow: discovered ? `0 0 10px ${dotColor}` : 'none',
                }}
              />
            );
          })}
          <span className="ml-1">
            {bothFound
              ? 'Both secret ornaments found'
              : `${foundIds.length} of 2 hidden ornaments found`}
          </span>
        </div>
      </div>
    </div>
  );
}
