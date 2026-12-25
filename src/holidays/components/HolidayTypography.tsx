import { useEffect, useRef } from 'react';
import gsap from 'gsap';
import type { LightingMood } from '../types';

interface HolidayTypographyProps {
  headline?: string;
  visible: boolean;
  revealKey: number;
  mood: LightingMood;
  reducedMotion: boolean;
}

export function HolidayTypography({
  headline = 'Happy Holidays',
  visible,
  revealKey,
  mood,
  reducedMotion,
}: HolidayTypographyProps) {
  const charsRef = useRef<Array<HTMLSpanElement | null>>([]);
  charsRef.current.length = headline.length;

  useEffect(() => {
    const chars = charsRef.current.filter(Boolean) as HTMLSpanElement[];

    gsap.killTweensOf(chars);

    if (!visible) {
      gsap.set(chars, { opacity: 0, y: 24, filter: 'blur(8px)' });
      return;
    }

    if (reducedMotion) {
      gsap.set(chars, { opacity: 1, y: 0, filter: 'blur(0px)' });
      return;
    }

    const tween = gsap.fromTo(
      chars,
      {
        opacity: 0,
        y: 28,
        filter: 'blur(8px)',
      },
      {
        opacity: 1,
        y: 0,
        filter: 'blur(0px)',
        duration: 1.05,
        stagger: 0.044,
        ease: 'power3.out',
      }
    );

    return () => {
      tween.kill();
    };
  }, [headline, visible, revealKey, reducedMotion]);

  const moodClass =
    mood === 'classic-hearth'
      ? 'holiday-title-hearth'
      : mood === 'frosted-crystal'
        ? 'holiday-title-crystal'
        : 'holiday-title-aurora';

  return (
    <div
      className={`pointer-events-none fixed inset-x-0 top-14 sm:top-16 md:top-20 md:inset-x-auto md:left-12 lg:left-16 z-20 flex flex-col items-center md:items-start px-6 md:px-0 ${moodClass}`}
      aria-live="polite"
    >
      <h1
        id="holiday-finale-heading"
        className="m-0 leading-[1.06] tracking-[-0.02em] text-center md:text-left select-none"
        style={{
          fontSize: 'clamp(2.25rem, 5.2vw, 4.35rem)',
        }}
      >
        {Array.from(headline).map((ch, idx) =>
          ch === ' ' ? (
            <span key={`${headline}-${idx}`} className="inline-block w-[0.28em]" aria-hidden="true">
              &nbsp;
            </span>
          ) : (
            <span
              key={`${headline}-${idx}`}
              ref={(el) => {
                charsRef.current[idx] = el;
              }}
              className="holiday-title-char"
              style={{
                animationDelay: `${idx * -0.18}s`,
              }}
            >
              {ch}
            </span>
          )
        )}
      </h1>
    </div>
  );
}
