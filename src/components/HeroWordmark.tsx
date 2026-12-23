import { useEffect, useRef, useState } from 'react';
import gsap from 'gsap';

interface HeroWordmarkProps {
  ready: boolean;
  reducedMotion: boolean;
  zeroGravity: boolean;
  suppressHover?: boolean;
  onToggleZeroGravity: () => void;
  onLetterCollision?: () => void;
}

// Strictly lowercase: "ganzo" — never uppercase
const WORDMARK_CHARS = ['g', 'a', 'n', 'z', 'o'] as const;

interface CharPhysics {
  wght: number;
  targetWght: number;
  soft: number;
  targetSoft: number;
  wonk: number;
  targetWonk: number;
  x: number;
  targetX: number;
  y: number;
  targetY: number;
  rot: number;
  targetRot: number;
  glow: number;
  targetGlow: number;
  // Zero-gravity floating Easter egg state
  vx: number;
  vy: number;
  vRot: number;
  homeCx: number;
  homeCy: number;
  radius: number;
}

export function HeroWordmark({
  ready,
  reducedMotion,
  zeroGravity,
  suppressHover = false,
  onToggleZeroGravity,
  onLetterCollision,
}: HeroWordmarkProps) {
  const containerRef = useRef<HTMLHeadingElement | null>(null);
  const charRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const hasRevealedRef = useRef(false);
  const lastTouchTapRef = useRef(0);
  const zeroGravityRef = useRef(zeroGravity);
  const suppressHoverRef = useRef(suppressHover);
  const prevZeroGravityRef = useRef(zeroGravity);
  const onCollisionRef = useRef(onLetterCollision);
  onCollisionRef.current = onLetterCollision;

  const [revealDone, setRevealDone] = useState(reducedMotion);

  useEffect(() => {
    zeroGravityRef.current = zeroGravity;
  }, [zeroGravity]);

  useEffect(() => {
    suppressHoverRef.current = suppressHover;
  }, [suppressHover]);

  // Initial masked state before intro finishes
  useEffect(() => {
    const chars = charRefs.current.filter((c): c is HTMLSpanElement => Boolean(c));
    if (reducedMotion) {
      gsap.set(chars, { yPercent: 0, opacity: 1 });
      setRevealDone(true);
      return;
    }
    if (!hasRevealedRef.current) {
      gsap.set(chars, { yPercent: 115, opacity: 0 });
    }
  }, [reducedMotion]);

  // Choreographed letter-by-letter masked reveal
  useEffect(() => {
    if (!ready || hasRevealedRef.current) return;
    hasRevealedRef.current = true;

    const chars = charRefs.current.filter((c): c is HTMLSpanElement => Boolean(c));
    if (reducedMotion) {
      gsap.set(chars, { yPercent: 0, opacity: 1 });
      setRevealDone(true);
      return;
    }

    const tween = gsap.to(chars, {
      yPercent: 0,
      opacity: 1,
      duration: 1.15,
      stagger: 0.07,
      delay: 0.22,
      ease: 'power4.out',
      onComplete: () => {
        setRevealDone(true);
      },
    });

    return () => {
      tween.kill();
    };
  }, [ready, reducedMotion]);

  // Proximity kinetic typography + hidden Zero-Gravity Easter Egg physics
  useEffect(() => {
    if (reducedMotion) return;

    const states: CharPhysics[] = WORDMARK_CHARS.map(() => ({
      wght: 320,
      targetWght: 320,
      soft: 25,
      targetSoft: 25,
      wonk: 0,
      targetWonk: 0,
      x: 0,
      targetX: 0,
      y: 0,
      targetY: 0,
      rot: 0,
      targetRot: 0,
      glow: 0,
      targetGlow: 0,
      vx: 0,
      vy: 0,
      vRot: 0,
      homeCx: 0,
      homeCy: 0,
      radius: 32,
    }));

    const pointer = { x: -9999, y: -9999, vx: 0, vy: 0, active: false };
    let lastBounceNoteTime = 0;

    const onPointerMove = (e: PointerEvent) => {
      const overPortal =
        e.target instanceof Element && Boolean(e.target.closest('[data-gift-portal="true"]'));
      if (overPortal) {
        pointer.active = false;
        return;
      }
      if (pointer.active) {
        pointer.vx = Math.max(-28, Math.min(28, (e.clientX - pointer.x) * 0.65));
        pointer.vy = Math.max(-28, Math.min(28, (e.clientY - pointer.y) * 0.65));
      }
      pointer.x = e.clientX;
      pointer.y = e.clientY;
      pointer.active = true;
    };

    const onPointerLeave = () => {
      pointer.active = false;
    };

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    document.addEventListener('pointerleave', onPointerLeave);

    let rafId = 0;

    const animate = (now: number) => {
      const isZeroG = zeroGravityRef.current;

      // Detect transition INTO zero-gravity: capture home positions & launch letters!
      if (isZeroG && !prevZeroGravityRef.current) {
        charRefs.current.forEach((el, i) => {
          if (!el) return;
          const st = states[i];
          const rect = el.getBoundingClientRect();
          // Subtract current offset to know exact baseline home center
          st.homeCx = rect.left + rect.width * 0.5 - st.x;
          st.homeCy = rect.top + rect.height * 0.5 - st.y;
          st.radius = Math.max(24, Math.min(rect.width, rect.height) * 0.44);

          // Playful upward & leftward launch across the open canvas
          const angle = Math.PI * (0.95 + i * 0.14) + (Math.random() - 0.5) * 0.35;
          const speed = 5.5 + Math.random() * 4.5;
          st.vx = Math.cos(angle) * speed;
          st.vy = Math.sin(angle) * speed - 3.2;
          st.vRot = (Math.random() - 0.5) * 4.5;
          st.glow = 1;
        });
      }
      prevZeroGravityRef.current = isZeroG;

      const radius = Math.min(260, Math.max(150, window.innerWidth * 0.22));
      const pad = 42;
      const vw = window.innerWidth;
      const vh = window.innerHeight;

      if (isZeroG) {
        // Zero-gravity floating & cursor-batting physics
        states.forEach((st) => {
          st.x += st.vx;
          st.y += st.vy;
          st.rot += st.vRot;

          // Gentle space drag + subtle float drift
          st.vx *= 0.994;
          st.vy *= 0.994;
          st.vRot *= 0.992;

          // Keep a tiny playful drift so letters never freeze completely
          if (Math.hypot(st.vx, st.vy) < 0.7) {
            st.vx += (Math.random() - 0.5) * 0.18;
            st.vy += (Math.random() - 0.5) * 0.18;
          }

          // Cursor air-hockey bat interaction
          const cx = st.homeCx + st.x;
          const cy = st.homeCy + st.y;
          if (pointer.active) {
            const dx = cx - pointer.x;
            const dy = cy - pointer.y;
            const dist = Math.hypot(dx, dy);
            const hitRadius = st.radius + 36;
            if (dist < hitRadius && dist > 0.5) {
              const nx = dx / dist;
              const ny = dy / dist;
              const push = (1 - dist / hitRadius) * 2.8;
              st.vx += nx * push + pointer.vx * 0.22;
              st.vy += ny * push + pointer.vy * 0.22;
              st.vRot += (nx * pointer.vy - ny * pointer.vx) * 0.04;
              st.targetWght = 780;
              st.targetSoft = 100;
              st.targetWonk = 1;
              st.targetGlow = 1;

              if (now - lastBounceNoteTime > 1800) {
                lastBounceNoteTime = now;
                onCollisionRef.current?.();
              }
            } else {
              st.targetWght = 380;
              st.targetSoft = 65;
              st.targetWonk = 0.6;
              st.targetGlow = 0.15;
            }
          }

          // Bounce off hairline viewport walls
          const newCx = st.homeCx + st.x;
          const newCy = st.homeCy + st.y;
          if (newCx - st.radius < pad) {
            st.x = pad + st.radius - st.homeCx;
            st.vx = Math.abs(st.vx) * 0.88 + 0.6;
            st.vRot += (Math.random() - 0.5) * 2.2;
          } else if (newCx + st.radius > vw - pad) {
            st.x = vw - pad - st.radius - st.homeCx;
            st.vx = -Math.abs(st.vx) * 0.88 - 0.6;
            st.vRot += (Math.random() - 0.5) * 2.2;
          }

          if (newCy - st.radius < pad) {
            st.y = pad + st.radius - st.homeCy;
            st.vy = Math.abs(st.vy) * 0.88 + 0.6;
            st.vRot += (Math.random() - 0.5) * 2.2;
          } else if (newCy + st.radius > vh - pad) {
            st.y = vh - pad - st.radius - st.homeCy;
            st.vy = -Math.abs(st.vy) * 0.88 - 0.6;
            st.vRot += (Math.random() - 0.5) * 2.2;
          }

          // Clamp max speed
          const spd = Math.hypot(st.vx, st.vy);
          if (spd > 18) {
            st.vx = (st.vx / spd) * 18;
            st.vy = (st.vy / spd) * 18;
          }
        });

        // Elastic letter-to-letter collisions
        for (let i = 0; i < states.length; i++) {
          for (let j = i + 1; j < states.length; j++) {
            const a = states[i];
            const b = states[j];
            const dx = b.homeCx + b.x - (a.homeCx + a.x);
            const dy = b.homeCy + b.y - (a.homeCy + a.y);
            const dist = Math.hypot(dx, dy);
            const minDist = (a.radius + b.radius) * 0.92;
            if (dist < minDist && dist > 0.1) {
              const nx = dx / dist;
              const ny = dy / dist;
              const overlap = (minDist - dist) * 0.5;
              a.x -= nx * overlap;
              a.y -= ny * overlap;
              b.x += nx * overlap;
              b.y += ny * overlap;

              const dvx = b.vx - a.vx;
              const dvy = b.vy - a.vy;
              const rel = dvx * nx + dvy * ny;
              if (rel < 0) {
                const imp = -rel * 0.92;
                a.vx -= nx * imp;
                a.vy -= ny * imp;
                b.vx += nx * imp;
                b.vy += ny * imp;
                a.glow = 0.9;
                b.glow = 0.9;

                if (now - lastBounceNoteTime > 2200) {
                  lastBounceNoteTime = now;
                  onCollisionRef.current?.();
                }
              }
            }
          }
        }
      }

      charRefs.current.forEach((el, i) => {
        if (!el) return;
        const st = states[i];

        if (!isZeroG) {
          if (pointer.active && !suppressHoverRef.current) {
            const rect = el.getBoundingClientRect();
            const cx = rect.left + rect.width * 0.5;
            const cy = rect.top + rect.height * 0.5;
            const dx = pointer.x - cx;
            const dy = pointer.y - cy;
            const dist = Math.hypot(dx, dy);

            if (dist < radius) {
              const proximity = 1 - dist / radius;
              const eased = proximity * proximity;
              st.targetWght = 320 + eased * 440;
              st.targetSoft = 25 + eased * 75;
              st.targetWonk = eased;
              st.targetX = (dx / radius) * 14 * proximity;
              st.targetY = (dy / radius) * 12 * proximity - eased * 6;
              st.targetRot = (dx / radius) * 4.5 * proximity;
              st.targetGlow = eased;
            } else {
              st.targetWght = 320;
              st.targetSoft = 25;
              st.targetWonk = 0;
              st.targetX = 0;
              st.targetY = 0;
              st.targetRot = 0;
              st.targetGlow = 0;
            }
          } else {
            st.targetWght = 320;
            st.targetSoft = 25;
            st.targetWonk = 0;
            st.targetX = 0;
            st.targetY = 0;
            st.targetRot = 0;
            st.targetGlow = 0;
          }

          // Smooth spring return when exiting zero-gravity or tracking cursor
          const lerp = 0.11;
          st.x += (st.targetX - st.x) * lerp;
          st.y += (st.targetY - st.y) * lerp;
          // Normalize rotation toward shortest path to targetRot
          if (Math.abs(st.rot) > 360) st.rot = st.rot % 360;
          st.rot += (st.targetRot - st.rot) * lerp;
        }

        const styleLerp = 0.12;
        st.wght += (st.targetWght - st.wght) * styleLerp;
        st.soft += (st.targetSoft - st.soft) * styleLerp;
        st.wonk += (st.targetWonk - st.wonk) * styleLerp;
        st.glow += (st.targetGlow - st.glow) * styleLerp;

        el.style.fontVariationSettings = `'wght' ${st.wght.toFixed(1)}, 'opsz' 144, 'SOFT' ${st.soft.toFixed(1)}, 'WONK' ${st.wonk.toFixed(2)}`;

        if (hasRevealedRef.current) {
          el.style.transform = `translate3d(${st.x.toFixed(2)}px, ${st.y.toFixed(2)}px, 0) rotate(${st.rot.toFixed(2)}deg)`;
        }

        if (st.glow > 0.04) {
          el.style.color = `color-mix(in srgb, var(--ink) ${((1 - st.glow * 0.58) * 100).toFixed(1)}%, var(--accent))`;
          el.style.textShadow = `0 0 ${(st.glow * 34).toFixed(1)}px var(--accent-soft)`;
        } else {
          el.style.color = 'var(--ink)';
          el.style.textShadow = 'none';
        }
      });

      pointer.vx *= 0.85;
      pointer.vy *= 0.85;

      rafId = requestAnimationFrame(animate);
    };

    rafId = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('pointermove', onPointerMove);
      document.removeEventListener('pointerleave', onPointerLeave);
    };
  }, [reducedMotion]);

  return (
    <div className="relative flex flex-col items-end justify-end pointer-events-auto">
      <h1
        ref={containerRef}
        data-cursor="wordmark"
        data-interactive="true"
        onDoubleClick={(e) => {
          e.stopPropagation();
          onToggleZeroGravity();
        }}
        onPointerUp={(e) => {
          // Mobile touch screens often suppress native dblclick when touch-action: none is active
          if (e.pointerType === 'mouse') return;
          e.stopPropagation();
          const now = performance.now();
          if (now - lastTouchTapRef.current < 360) {
            lastTouchTapRef.current = 0;
            onToggleZeroGravity();
          } else {
            lastTouchTapRef.current = now;
          }
        }}
        aria-label="ganzo"
        className="ganzo-wordmark relative inline-flex items-baseline justify-end select-none text-[clamp(3.75rem,11.5vw,9.75rem)] font-light"
        style={{ textTransform: 'none', lineHeight: 1.05 }}
      >
        {WORDMARK_CHARS.map((char, index) => (
          <span
            key={index}
            className={`inline-block align-baseline pt-[0.12em] pb-[0.32em] px-[0.025em] ${
              revealDone ? 'overflow-visible' : 'overflow-hidden'
            }`}
          >
            <span
              ref={(el) => {
                charRefs.current[index] = el;
              }}
              className="ganzo-char"
              style={{
                fontVariationSettings: "'wght' 320, 'opsz' 144, 'SOFT' 25, 'WONK' 0",
                textTransform: 'none',
              }}
            >
              {char}
            </span>
          </span>
        ))}
      </h1>
    </div>
  );
}
