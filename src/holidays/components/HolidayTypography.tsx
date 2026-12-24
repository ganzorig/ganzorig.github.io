import { useEffect, useRef } from 'react';
import gsap from 'gsap';
import type { LightingMood } from '../types';

interface HolidayTypographyProps {
  visible: boolean;
  revealKey: number;
  mood: LightingMood;
  reducedMotion: boolean;
}

const HEADLINE = 'Happy Holidays';

export function HolidayTypography({
  visible,
  revealKey,
  mood,
  reducedMotion,
}: HolidayTypographyProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const charsRef = useRef<Array<HTMLSpanElement | null>>([]);
  const subRef = useRef<HTMLParagraphElement>(null);
  const ruleRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const chars = charsRef.current.filter(Boolean) as HTMLSpanElement[];
    const sub = subRef.current;
    const rule = ruleRef.current;

    gsap.killTweensOf([...chars, sub, rule]);

    if (!visible) {
      gsap.set(chars, { opacity: 0, y: 24, filter: 'blur(8px)' });
      if (sub) gsap.set(sub, { opacity: 0, y: 12 });
      if (rule) gsap.set(rule, { scaleX: 0, opacity: 0 });
      return;
    }

    if (reducedMotion) {
      gsap.set(chars, { opacity: 1, y: 0, filter: 'blur(0px)' });
      if (sub) gsap.set(sub, { opacity: 1, y: 0 });
      if (rule) gsap.set(rule, { scaleX: 1, opacity: 0.55 });
      return;
    }

    const tl = gsap.timeline();
    tl.fromTo(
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
      },
      0
    );

    if (rule) {
      tl.fromTo(
        rule,
        { scaleX: 0, opacity: 0 },
        { scaleX: 1, opacity: 0.55, duration: 0.9, ease: 'power2.out' },
        0.48
      );
    }

    if (sub) {
      tl.fromTo(
        sub,
        { opacity: 0, y: 12 },
        { opacity: 1, y: 0, duration: 0.95, ease: 'power2.out' },
        0.62
      );
    }

    return () => {
      tl.kill();
    };
  }, [visible, revealKey, reducedMotion]);

  const moodClass =
    mood === 'classic-hearth'
      ? 'holiday-title-hearth'
      : mood === 'frosted-crystal'
        ? 'holiday-title-crystal'
        : 'holiday-title-aurora';

  return (
    <div
      ref={containerRef}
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
        {Array.from(HEADLINE).map((ch, idx) =>
          ch === ' ' ? (
            <span key={idx} className="inline-block w-[0.28em]" aria-hidden="true">
              &nbsp;
            </span>
          ) : (
            <span
              key={idx}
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

      <div className="mt-2.5 sm:mt-3 flex items-center gap-3">
        <span
          ref={ruleRef}
          aria-hidden="true"
          className="inline-block h-px w-8 sm:w-10 origin-left bg-[#e6c88a]"
        />
        <p
          ref={subRef}
          className="m-0 font-mono text-[10.5px] sm:text-[11.5px] tracking-[0.16em] uppercase text-[#f4efe6]/65"
        >
          Warmth, wonder &amp; bright winter nights
        </p>
      </div>
    </div>
  );
}
