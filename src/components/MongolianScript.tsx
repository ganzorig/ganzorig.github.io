import { useEffect, useId, useRef, useState } from 'react';
import gsap from 'gsap';

interface MongolianScriptProps {
  ready: boolean;
  reducedMotion: boolean;
  className?: string;
}

/**
 * Slender, fine-brush calligraphy Traditional Mongolian Vertical Script (Mongol Bichig)
 * for "ᠭᠠᠩᠵᠣᠷᠢᠭ" (G-a-ng-j-o-r-i-g).
 *
 * Rendered as ordered inline SVG calligraphic brush <path> shapes so it displays
 * identically across all OSes and browsers without runtime Unicode shaping issues.
 */
const MONGOL_CALLIGRAPHY_VIEWBOX = '0 0 124 316';
const MONGOL_CALLIGRAPHY_HEIGHT = 316;

const MONGOL_CALLIGRAPHY_STROKES: string[] = [
  // Outer brush dot (initial ᠭ diacritic)
  'M17,41 C20,38 26,40 28,45 C29,47 26,48 23,47 C20,45 16,43 17,41 Z',
  // Inner brush dot (initial ᠭ diacritic)
  'M31,29 C34,26 40,28 42,33 C43,35 40,36 37,35 C34,33 30,31 31,29 Z',
  // Crown (titem) of initial ᠭ — fine reed-pen entry hair -> graceful calligraphic arch -> thin sweeping taper
  'M49,26 C48,30 50,34 54,34 C58,34 62,27 69,24 C78,20 88,25 88,32 C88,39 78,43 66,44 C58,44 50,43 42,47 C48,49 56,49 67,48 C82,47 94,41 94,31 C94,21 84,16 74,15 C71,12 69,7 66,7 C64,7 63,10 64,13 C65,17 62,21 58,24 C54,27 51,26 50,23 C50,22 49,24 49,26 Z',
  // Upper slender calligraphic spine (nuruu)
  'M67.5,45 C66.8,64 66.2,86 66.2,104 L69.6,103.5 C70.1,85 70.6,64 70.8,45 Z',
  // First tooth (ᠠ) — thin curved brush flick
  'M67.5,56 C58,57 48,60 40,65 C48,65 58,64 67.5,61 Z',
  // Second tooth (ᠩ-1)
  'M67.2,72 C57,73 47,76 39,81 C47,81 57,80 67.2,77 Z',
  // Third tooth (ᠩ-2)
  'M67,88 C57,89 47,92 40,97 C48,97 57,96 67,93 Z',
  // Sweeping rightward bow (ᠩ) — hairline entry -> ink swell on curve -> thin exit
  'M67,102 C58,103 48,107 41,113 C48,113 56,110 64,107 C74,104 84,108 84,116 C84,124 75,129 65,131 L65,134.5 C78,133 90,126 90,115 C90,104 79,99 67,102 Z',
  // Lower slender calligraphic spine (nuruu)
  'M65.5,131 C64.8,170 64.5,214 64.8,261 L68,260 C68.2,214 68.5,170 68.8,131 Z',
  // Upward-sweeping calligraphic arm (ᠵ)
  'M66,158 C58,158 50,155 47,149 C43,142 39,133 32,128 C36,133 39,142 42,150 C45,158 54,162 66,161.5 Z',
  // Delicate calligraphic belly loop (ᠣ)
  'M66,172 C52,172 41,178 41,187 C41,196 51,201 66,201 L66,198 C54,198 46.5,193.5 46.5,187 C46.5,180.5 54,175 66,175 Z',
  // Sweeping diagonal slash + delicate upper fork (ᠷ)
  'M66,206 C56,214 43,223 26,230 C32,231.5 38,231 43,228 C51,222 59,215 66,209.5 Z',
  'M47,219 C43.5,214 40,210 35,207 C37,211.5 40,216 43,220.5 Z',
  // Sleek tapering shin flick (ᠢ)
  'M66,234 C53,240 40,247 28,253 C34,254 40,253.5 45,250.5 C52,245.5 59,240 66,237 Z',
  // Final ᠭ delicate pre-tail flick
  'M66,255 C57,256 48,259 42,263 C49,263.5 57,262.5 66,259.5 Z',
  // Final ᠭ sweeping calligraphic brush tail (suul)
  'M67.5,258 C57,261 46,270 39,280 C52,281 67,287 82,296 C92,302 102,305 111,301 C115,299 117,295 115,293.5 C113,292.5 109,296 102,296.5 C94,297 84,291 74,285 C63,279 53,276 46,276.5 C52,270 60,264.5 68,262 Z',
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
              stopOpacity="0.78"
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
              stopOpacity="0.78"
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
              fillOpacity={isHovered ? 0.98 : 0.8}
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
            strokeWidth={0.75}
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
