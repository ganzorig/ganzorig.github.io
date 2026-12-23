import { useEffect, useRef, useState } from 'react';

interface CustomCursorProps {
  reducedMotion: boolean;
}

export function CustomCursor({ reducedMotion }: CustomCursorProps) {
  const dotRef = useRef<HTMLDivElement | null>(null);
  const ringRef = useRef<HTMLDivElement | null>(null);
  const [enabled, setEnabled] = useState(false);

  useEffect(() => {
    if (reducedMotion || typeof window === 'undefined' || !window.matchMedia) {
      setEnabled(false);
      return;
    }

    const mq = window.matchMedia('(pointer: fine) and (hover: hover)');
    const update = () => setEnabled(mq.matches);
    update();
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, [reducedMotion]);

  useEffect(() => {
    if (!enabled) {
      document.body.classList.remove('has-custom-cursor');
      return;
    }

    document.body.classList.add('has-custom-cursor');

    const dot = dotRef.current;
    const ring = ringRef.current;
    if (!dot || !ring) return;

    const state = {
      visible: false,
      mouseX: window.innerWidth / 2,
      mouseY: window.innerHeight / 2,
      dotX: window.innerWidth / 2,
      dotY: window.innerHeight / 2,
      ringX: window.innerWidth / 2,
      ringY: window.innerHeight / 2,
      ringScale: 1,
      targetRingScale: 1,
      mode: 'default' as 'default' | 'wordmark' | 'magnetic',
      isDown: false,
      magnetRect: null as DOMRect | null,
    };

    const onPointerMove = (e: PointerEvent) => {
      state.visible = true;
      state.mouseX = e.clientX;
      state.mouseY = e.clientY;

      const target = e.target instanceof Element ? e.target : null;
      const wordmark = target?.closest('[data-cursor="wordmark"]');
      const magnetic = target?.closest('[data-cursor="magnetic"]');

      if (wordmark) {
        state.mode = 'wordmark';
        state.magnetRect = null;
      } else if (magnetic) {
        state.mode = 'magnetic';
        state.magnetRect = magnetic.getBoundingClientRect();
      } else {
        state.mode = 'default';
        state.magnetRect = null;
      }
    };

    const onPointerDown = () => {
      state.isDown = true;
    };

    const onPointerUp = () => {
      state.isDown = false;
    };

    const onPointerLeave = () => {
      state.visible = false;
    };

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerdown', onPointerDown, { passive: true });
    window.addEventListener('pointerup', onPointerUp, { passive: true });
    document.addEventListener('pointerleave', onPointerLeave);

    let rafId = 0;

    const render = () => {
      let targetRingX = state.mouseX;
      let targetRingY = state.mouseY;

      if (state.mode === 'magnetic' && state.magnetRect) {
        const cx = state.magnetRect.left + state.magnetRect.width / 2;
        const cy = state.magnetRect.top + state.magnetRect.height / 2;
        targetRingX = cx + (state.mouseX - cx) * 0.25;
        targetRingY = cy + (state.mouseY - cy) * 0.25;
        state.targetRingScale = 1.45;
      } else if (state.mode === 'wordmark') {
        state.targetRingScale = 2.65;
      } else if (state.isDown) {
        state.targetRingScale = 0.72;
      } else {
        state.targetRingScale = 1;
      }

      state.dotX += (state.mouseX - state.dotX) * 0.36;
      state.dotY += (state.mouseY - state.dotY) * 0.36;
      state.ringX += (targetRingX - state.ringX) * 0.16;
      state.ringY += (targetRingY - state.ringY) * 0.16;
      state.ringScale += (state.targetRingScale - state.ringScale) * 0.16;

      const opacity = state.visible ? '1' : '0';
      dot.style.opacity = state.mode === 'wordmark' ? '0' : opacity;
      dot.style.transform = `translate3d(${state.dotX}px, ${state.dotY}px, 0) translate(-50%, -50%)`;

      ring.style.opacity = opacity;
      ring.style.transform = `translate3d(${state.ringX}px, ${state.ringY}px, 0) translate(-50%, -50%) scale(${state.ringScale.toFixed(3)})`;

      if (state.mode === 'wordmark') {
        ring.style.mixBlendMode = 'difference';
        ring.style.backgroundColor = '#F2EFE9';
        ring.style.borderColor = 'transparent';
      } else if (state.mode === 'magnetic') {
        ring.style.mixBlendMode = 'normal';
        ring.style.backgroundColor = 'transparent';
        ring.style.borderColor = 'var(--accent)';
      } else {
        ring.style.mixBlendMode = 'normal';
        ring.style.backgroundColor = 'transparent';
        ring.style.borderColor = 'var(--ink-muted)';
      }

      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);

    return () => {
      cancelAnimationFrame(rafId);
      document.body.classList.remove('has-custom-cursor');
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointerup', onPointerUp);
      document.removeEventListener('pointerleave', onPointerLeave);
    };
  }, [enabled]);

  if (!enabled) return null;

  return (
    <>
      <div
        ref={ringRef}
        aria-hidden="true"
        className="fixed top-0 left-0 z-[70] pointer-events-none w-8 h-8 rounded-full border transition-[background-color,border-color] duration-300"
        style={{ opacity: 0, borderWidth: '1px' }}
      />
      <div
        ref={dotRef}
        aria-hidden="true"
        className="fixed top-0 left-0 z-[71] pointer-events-none w-1.5 h-1.5 rounded-full transition-opacity duration-200"
        style={{ opacity: 0, backgroundColor: 'var(--accent)' }}
      />
    </>
  );
}
