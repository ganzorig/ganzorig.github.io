import { useEffect, useRef, useState } from 'react';
import gsap from 'gsap';

interface PreloaderProps {
  reducedMotion: boolean;
  onComplete: () => void;
}

export function Preloader({ reducedMotion, onComplete }: PreloaderProps) {
  const overlayRef = useRef<HTMLDivElement | null>(null);
  const barRef = useRef<HTMLDivElement | null>(null);
  const [count, setCount] = useState(0);
  const [done, setDone] = useState(false);

  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  useEffect(() => {
    if (reducedMotion) {
      setDone(true);
      onCompleteRef.current();
      return;
    }

    const counter = { value: 0 };
    const tl = gsap.timeline({
      onComplete: () => {
        setDone(true);
      },
    });

    tl.to(counter, {
      value: 100,
      duration: 1.05,
      ease: 'power3.inOut',
      onUpdate: () => {
        const rounded = Math.round(counter.value);
        setCount(rounded);
        if (barRef.current) {
          barRef.current.style.transform = `scaleX(${counter.value / 100})`;
        }
      },
    })
      .add(() => {
        onCompleteRef.current();
      }, '-=0.18')
      .to(
        overlayRef.current,
        {
          opacity: 0,
          duration: 0.72,
          ease: 'power3.inOut',
        },
        '-=0.12'
      );

    return () => {
      tl.kill();
    };
  }, [reducedMotion]);

  if (done) return null;

  return (
    <div
      ref={overlayRef}
      aria-hidden="true"
      className="fixed inset-0 z-50 flex flex-col justify-end p-6 sm:p-10 pointer-events-none"
      style={{ backgroundColor: 'var(--bg)' }}
    >
      <div className="flex items-end justify-between w-full">
        <div className="flex items-center gap-2.5 text-[11px] tracking-[0.08em]" style={{ color: 'var(--ink-muted)' }}>
          <span
            className="inline-block w-1.5 h-1.5 rounded-full"
            style={{ backgroundColor: 'var(--accent)' }}
          />
          <span>Solstice</span>
        </div>

        <div className="flex flex-col items-end gap-2.5">
          <span
            className="font-mono text-xs sm:text-sm tabular-nums tracking-[0.14em]"
            style={{ color: 'var(--ink)' }}
          >
            {String(count).padStart(2, '0')}
          </span>
          <div
            className="w-24 sm:w-32 h-px overflow-hidden"
            style={{ backgroundColor: 'var(--border)' }}
          >
            <div
              ref={barRef}
              className="w-full h-full origin-left"
              style={{
                backgroundColor: 'var(--accent)',
                transform: 'scaleX(0)',
              }}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
