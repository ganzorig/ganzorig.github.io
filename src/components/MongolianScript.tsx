import { useEffect, useId, useRef, useState } from 'react';
import gsap from 'gsap';

interface MongolianScriptProps {
  ready: boolean;
  reducedMotion: boolean;
  className?: string;
}

/**
 * Hand-crafted brush-calligraphy Traditional Mongolian Vertical Script (Mongol Bichig)
 * for "ᠭᠠᠩᠵᠣᠷᠢᠭ" (G-a-ng-j-o-r-i-g).
 *
 * Rendered as ordered inline SVG calligraphic brush <path> shapes so it displays
 * identically across all OSes and browsers without runtime Unicode shaping issues.
 */
const MONGOL_CALLIGRAPHY_VIEWBOX = '0 0 124 316';
const MONGOL_CALLIGRAPHY_HEIGHT = 316;

const MONGOL_CALLIGRAPHY_STROKES: string[] = [
  // Outer brush dot (initial ᠭ diacritic)
  'M13,40 C16,35 25,38 28,45 C29,48 25,51 21,48 C17,46 11,42 13,40 Z',
  // Inner brush dot (initial ᠭ diacritic)
  'M28,27 C32,22 41,25 43,32 C44,35 40,38 36,35 C32,33 26,29 28,27 Z',
  // Crown (titem) of initial ᠭ — fluid ink arch & shoulder
  'M47,25 C46,30 48,36 53,36 C58,36 62,29 69,26 C79,22 89,27 89,34 C89,41 79,45 67,45 C58,45 50,43 41,47 C47,50 56,51 67,50 C84,50 98,43 99,32 C100,21 88,14 75,13 C72,10 70,6 65,6 C62,6 61,9 63,13 C64,17 61,21 57,24 C53,26 50,25 49,21 C48,19 47,22 47,25 Z',
  // Upper vertical brush spine (nuruu)
  'M67,45 C66,64 65,86 65,104 L71,103 C72,85 73,64 73,45 Z',
  // First tooth (ᠠ)
  'M67,55 C57,56 46,60 39,64 C46,65 57,65 67,63 Z',
  // Second tooth (ᠩ-1)
  'M67,71 C56,72 45,76 38,80 C46,81 57,81 67,79 Z',
  // Third tooth (ᠩ-2)
  'M66,87 C55,88 44,92 38,96 C46,97 56,97 66,95 Z',
  // Sweeping rightward bow (ᠩ)
  'M66,101 C56,102 46,106 39,112 C46,113 54,111 62,108 C73,104 83,108 83,116 C83,124 74,129 64,130 L64,135 C79,134 92,127 92,115 C92,103 80,98 66,101 Z',
  // Lower vertical brush spine (nuruu)
  'M64,130 C63,168 63,212 63,260 L69,259 C69,212 70,168 70,130 Z',
  // Upward-sweeping calligraphic arm (ᠵ)
  'M65,157 C57,157 49,154 46,149 C42,143 39,134 31,130 C35,135 38,143 40,151 C43,160 52,163 65,163 Z',
  // Organic calligraphic belly loop (ᠣ)
  'M65,171 C50,171 38,177 38,187 C38,197 49,202 65,202 L65,197 C53,197 46,193 46,187 C46,180 53,176 65,176 Z',
  // Diagonal sweeping slash + upper fork (ᠷ)
  'M65,205 C55,213 42,222 25,229 C32,231 39,231 44,228 C52,223 59,217 65,211 Z',
  'M47,218 C43,213 39,209 34,206 C36,211 39,216 42,220 Z',
  // Sleek tapering shin flick (ᠢ)
  'M65,233 C52,239 39,246 27,252 C33,254 40,254 45,251 C52,246 59,241 65,238 Z',
  // Final ᠭ pre-tail tooth
  'M65,254 C56,255 47,259 41,262 C48,263 56,263 65,261 Z',
  // Final ᠭ sweeping calligraphic brush tail (suul)
  'M68,257 C57,260 46,269 38,280 C52,281 67,287 81,296 C91,302 100,305 109,301 C113,299 116,294 113,292 C111,291 107,295 101,295 C93,295 83,289 73,283 C63,278 53,275 47,275 C53,269 61,264 69,263 Z',
];

export function MongolianScript({
  ready,
  reducedMotion,
  className = '',
}: MongolianScriptProps) {
  const uid = useId().replace(/:/g, '');
  const gradientId = `mongol-shimmer-${uid}`;
  const clipId = `mongol-reveal-${uid}`;

  const outlineRefs = useRef<(SVGPathElement | null)[]>([]);
  const clipRectRef = useRef<SVGRectElement | null>(null);
  const shimmerStopRefs = useRef<(SVGStopElement | null)[]>([]);
  const shimmerTweenRef = useRef<gsap.core.Tween | null>(null);
  const hasDrawnRef = useRef(false);
  const [isHovered, setIsHovered] = useState(false);

  // Prepare stroke-dasharray on mount
  useEffect(() => {
    outlineRefs.current.forEach((path) => {
      if (!path) return;
      const len = path.getTotalLength();
      path.style.strokeDasharray = `${len}`;
      path.style.strokeDashoffset = reducedMotion ? '0' : `${len}`;
      path.style.opacity = reducedMotion ? '0' : '0.88';
    });
    if (clipRectRef.current) {
      clipRectRef.current.setAttribute(
        'height',
        reducedMotion ? `${MONGOL_CALLIGRAPHY_HEIGHT}` : '0'
      );
    }
  }, [reducedMotion]);

  // Choreographed top-to-bottom ink-stroke draw + calligraphic fill flow
  useEffect(() => {
    if (!ready || hasDrawnRef.current) return;
    hasDrawnRef.current = true;

    const outlines = outlineRefs.current.filter((p): p is SVGPathElement => Boolean(p));
    const clipRect = clipRectRef.current;
    if (!clipRect) return;

    if (reducedMotion) {
      outlines.forEach((p) => {
        p.style.strokeDashoffset = '0';
        p.style.opacity = '0';
      });
      clipRect.setAttribute('height', `${MONGOL_CALLIGRAPHY_HEIGHT}`);
      return;
    }

    const tl = gsap.timeline({ delay: 0.08 });

    outlines.forEach((path, idx) => {
      const len = path.getTotalLength();
      const dur = Math.max(0.28, Math.min(0.65, len / 260));
      tl.to(
        path,
        {
          strokeDashoffset: 0,
          duration: dur,
          ease: 'power2.inOut',
        },
        idx * 0.055
      );
    });

    tl.to(
      clipRect,
      {
        attr: { height: MONGOL_CALLIGRAPHY_HEIGHT },
        duration: 1.45,
        ease: 'power2.inOut',
      },
      0.16
    ).to(
      outlines,
      {
        opacity: 0,
        duration: 0.5,
        ease: 'power2.out',
      },
      '-=0.35'
    );

    return () => {
      tl.kill();
    };
  }, [ready, reducedMotion]);

  // Champagne Gold shimmer sweep down the vertical calligraphy on hover
  const handleMouseEnter = () => {
    setIsHovered(true);
    if (reducedMotion) return;

    shimmerTweenRef.current?.kill();
    const proxy = { pos: -0.35 };
    shimmerTweenRef.current = gsap.to(proxy, {
      pos: 1.35,
      duration: 1.35,
      ease: 'power2.inOut',
      onUpdate: () => {
        const [s0, s1, s2] = shimmerStopRefs.current;
        if (s0) s0.setAttribute('offset', `${Math.max(0, (proxy.pos - 0.28) * 100)}%`);
        if (s1) s1.setAttribute('offset', `${Math.max(0, Math.min(100, proxy.pos * 100))}%`);
        if (s2) s2.setAttribute('offset', `${Math.min(100, (proxy.pos + 0.28) * 100)}%`);
      },
    });
  };

  const handleMouseLeave = () => {
    setIsHovered(false);
  };

  return (
    <aside
      aria-label="Traditional Mongolian vertical calligraphy: ᠭᠠᠩᠵᠣᠷᠢᠭ"
      data-interactive="true"
      data-cursor="magnetic"
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
      className={`group flex flex-col items-center justify-center select-none pointer-events-auto ${className}`}
    >
      {/* Top architectural hairline rule */}
      <span
        className="w-px h-10 sm:h-14 mb-4 transition-colors duration-500"
        style={{
          background:
            'linear-gradient(to bottom, transparent, var(--border-strong), var(--border))',
        }}
      />

      <svg
        viewBox={MONGOL_CALLIGRAPHY_VIEWBOX}
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="w-16 sm:w-20 md:w-[92px] h-auto overflow-visible transition-transform duration-700 ease-out group-hover:scale-[1.03]"
        role="img"
        aria-label="ᠭᠠᠩᠵᠣᠷᠢᠭ"
      >
        <defs>
          <clipPath id={clipId}>
            <rect
              ref={clipRectRef}
              x="0"
              y="0"
              width="124"
              height="0"
            />
          </clipPath>

          <linearGradient id={gradientId} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop
              ref={(el) => {
                shimmerStopRefs.current[0] = el;
              }}
              offset="0%"
              stopColor="var(--ink)"
              stopOpacity="0.76"
            />
            <stop
              ref={(el) => {
                shimmerStopRefs.current[1] = el;
              }}
              offset="0%"
              stopColor="var(--accent)"
              stopOpacity="1"
            />
            <stop
              ref={(el) => {
                shimmerStopRefs.current[2] = el;
              }}
              offset="0%"
              stopColor="var(--ink)"
              stopOpacity="0.76"
            />
          </linearGradient>
        </defs>

        {/* Calligraphic brush ink fills revealed top-to-bottom */}
        <g clipPath={`url(#${clipId})`}>
          {MONGOL_CALLIGRAPHY_STROKES.map((d, idx) => (
            <path
              key={`fill-${idx}`}
              d={d}
              fill={isHovered ? `url(#${gradientId})` : 'var(--ink)'}
              fillOpacity={isHovered ? 0.96 : 0.78}
              style={{ transition: 'fill-opacity 0.5s ease' }}
            />
          ))}
        </g>

        {/* Hairline stroke contours drawn sequentially via GSAP on intro */}
        {MONGOL_CALLIGRAPHY_STROKES.map((d, idx) => (
          <path
            key={`outline-${idx}`}
            ref={(el) => {
              outlineRefs.current[idx] = el;
            }}
            d={d}
            fill="none"
            stroke="var(--accent)"
            strokeWidth={0.9}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        ))}
      </svg>

      {/* Bottom architectural hairline rule */}
      <span
        className="w-px h-10 sm:h-14 mt-4 transition-colors duration-500"
        style={{
          background:
            'linear-gradient(to top, transparent, var(--border-strong), var(--border))',
        }}
      />
    </aside>
  );
}
