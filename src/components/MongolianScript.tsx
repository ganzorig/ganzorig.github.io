import { useEffect, useId, useRef, useState } from 'react';
import gsap from 'gsap';

interface MongolianScriptProps {
  ready: boolean;
  reducedMotion: boolean;
  className?: string;
}

/**
 * Slender, flowing cursive Traditional Mongolian calligraphy (Mongol Bichig)
 * for "ᠭᠠᠩᠵᠣᠷᠢᠭ", traced smoothly as a pure inline SVG vector path.
 */
const MONGOL_CALLIGRAPHY_VIEWBOX = '0 0 92 380';
const MONGOL_CALLIGRAPHY_HEIGHT = 380;

const MONGOL_CALLIGRAPHY_PATH =
  'M63.1,13.5 Q62.0,11.0 62.5,10.7 Q63.0,10.3 65.0,10.6 Q67.0,11.0 68.5,11.6 Q70.0,12.3 70.8,13.2 Q71.5,14.0 71.3,16.0 Q71.1,18.0 69.0,21.5 Q66.9,25.0 70.4,27.9 Q74.0,30.8 75.0,34.9 Q76.1,39.0 75.5,40.6 Q75.0,42.2 73.5,43.8 Q72.0,45.4 64.0,50.5 Q56.0,55.6 55.5,56.3 Q54.9,57.0 55.5,57.6 Q56.0,58.2 59.0,59.5 Q62.0,60.9 62.6,61.9 Q63.3,63.0 61.8,69.0 Q60.3,75.0 58.2,78.5 Q56.2,82.0 56.5,82.5 Q56.9,83.0 57.0,83.0 Q57.0,83.0 59.5,83.7 Q62.0,84.3 62.6,85.1 Q63.2,86.0 62.4,88.5 Q61.7,91.0 61.3,95.5 Q60.9,100.0 58.4,105.5 Q56.0,111.0 59.0,111.8 Q62.0,112.7 62.7,113.3 Q63.4,114.0 62.6,117.5 Q61.8,121.0 61.5,123.5 Q61.3,126.0 61.4,126.5 Q61.4,127.0 61.7,127.4 Q62.0,127.8 65.5,128.8 Q69.0,129.9 71.5,131.3 Q74.0,132.8 75.3,134.4 Q76.6,136.0 77.0,138.0 Q77.5,140.0 76.2,142.9 Q75.0,145.8 69.0,151.0 Q63.0,156.1 62.1,157.6 Q61.2,159.0 60.5,170.0 Q59.8,181.0 61.1,183.5 Q62.5,186.0 61.9,188.5 Q61.4,191.0 61.2,218.0 Q61.0,245.0 60.5,247.0 Q60.1,249.0 58.4,251.5 Q56.8,254.0 56.9,254.5 Q57.0,255.0 57.0,255.0 Q57.0,255.0 59.2,256.5 Q61.5,258.0 62.0,259.0 Q62.4,260.0 61.8,269.0 Q61.2,278.0 60.1,280.4 Q59.0,282.7 56.4,285.9 Q53.8,289.0 54.4,289.6 Q55.0,290.3 57.7,291.1 Q60.3,292.0 61.7,293.5 Q63.0,295.0 62.4,297.0 Q61.8,299.0 61.4,306.0 Q61.0,313.0 60.1,315.5 Q59.2,318.0 57.6,320.5 Q56.1,323.0 56.5,323.5 Q57.0,324.0 57.0,324.0 Q57.0,324.0 59.5,324.4 Q62.0,324.8 62.8,325.9 Q63.6,327.0 62.8,329.5 Q62.0,332.0 61.4,337.0 Q60.9,342.0 55.8,345.5 Q50.7,349.0 50.3,350.0 Q49.9,351.0 59.4,356.7 Q69.0,362.5 71.0,363.0 Q73.0,363.5 75.5,363.4 Q78.0,363.3 78.4,363.7 Q78.9,364.0 76.4,366.7 Q74.0,369.4 72.5,369.9 Q71.0,370.4 67.9,369.2 Q64.8,368.0 57.4,362.3 Q50.0,356.5 46.4,355.3 Q42.8,354.0 43.4,353.0 Q44.0,351.9 48.5,347.7 Q53.0,343.5 53.7,342.3 Q54.5,341.0 54.2,334.8 Q54.0,328.5 53.0,328.2 Q52.0,327.8 49.0,329.0 Q46.0,330.1 45.5,330.2 Q45.0,330.2 44.5,330.1 Q44.0,330.0 44.0,330.0 Q44.0,330.0 43.7,329.5 Q43.5,329.0 46.9,325.0 Q50.4,321.0 52.2,317.5 Q54.1,314.0 54.3,306.5 Q54.5,299.0 53.9,296.5 Q53.3,294.0 52.2,293.3 Q51.0,292.6 49.5,293.3 Q48.1,294.0 39.5,303.2 Q31.0,312.4 30.5,312.6 Q30.0,312.9 29.5,312.9 Q29.0,312.9 27.2,311.4 Q25.4,310.0 37.9,297.0 Q50.3,284.0 51.9,282.0 Q53.4,280.0 54.0,278.0 Q54.7,276.0 54.6,268.5 Q54.6,261.0 54.5,260.5 Q54.5,260.0 54.3,259.5 Q54.1,259.0 54.0,258.9 Q54.0,258.9 53.5,258.6 Q53.0,258.3 52.0,258.8 Q51.0,259.3 41.0,269.9 Q31.0,280.5 30.0,280.7 Q29.0,280.9 27.4,279.5 Q25.8,278.0 33.9,269.5 Q42.0,261.0 36.7,255.5 Q31.5,250.0 31.7,249.5 Q32.0,249.1 34.0,249.2 Q36.0,249.4 41.5,252.3 Q47.0,255.2 48.0,254.8 Q49.0,254.4 50.0,253.2 Q51.1,252.0 52.8,248.5 Q54.5,245.0 54.2,239.4 Q54.0,233.8 53.5,233.5 Q53.0,233.3 52.5,233.3 Q52.0,233.4 48.0,234.2 Q44.0,235.1 41.5,234.6 Q39.0,234.1 36.4,231.5 Q33.8,229.0 33.0,225.0 Q32.1,221.0 33.1,217.0 Q34.0,213.0 36.5,209.5 Q38.9,206.0 42.0,204.0 Q45.0,201.9 49.0,201.5 Q53.0,201.1 53.8,200.1 Q54.6,199.0 54.3,192.5 Q54.1,186.0 53.0,185.3 Q52.0,184.6 47.5,185.1 Q43.0,185.6 40.8,184.8 Q38.7,184.0 37.7,182.5 Q36.7,181.0 35.9,175.5 Q35.1,170.0 35.5,169.7 Q36.0,169.3 36.5,169.4 Q37.0,169.4 38.2,170.2 Q39.5,171.0 41.4,175.0 Q43.4,179.0 44.7,180.4 Q46.0,181.7 47.5,181.9 Q49.0,182.1 51.5,181.5 Q54.0,181.0 54.3,169.0 Q54.6,157.0 60.0,151.5 Q65.5,146.0 67.0,142.0 Q68.5,138.0 68.4,136.5 Q68.3,135.0 67.7,133.9 Q67.0,132.9 66.0,132.1 Q65.0,131.4 63.5,131.2 Q62.0,131.1 59.5,132.4 Q57.0,133.7 52.7,137.9 Q48.5,142.0 47.2,142.0 Q46.0,142.1 45.3,141.5 Q44.6,141.0 49.1,135.0 Q53.5,129.0 54.1,124.5 Q54.7,120.0 54.6,118.5 Q54.5,117.0 53.8,116.2 Q53.0,115.3 50.0,116.6 Q47.0,117.9 46.5,117.9 Q46.0,118.0 45.5,118.0 Q45.0,117.9 44.5,117.6 Q44.0,117.4 43.9,117.2 Q43.7,117.0 48.1,111.0 Q52.4,105.0 53.5,100.5 Q54.7,96.0 54.3,91.8 Q54.0,87.5 53.0,87.2 Q52.0,86.8 49.0,88.0 Q46.0,89.2 45.5,89.2 Q45.0,89.2 44.6,89.1 Q44.2,89.0 44.1,88.9 Q44.0,88.7 43.9,88.4 Q43.8,88.0 47.7,83.5 Q51.6,79.0 53.1,74.5 Q54.6,70.0 54.5,67.5 Q54.3,65.0 53.7,63.5 Q53.1,62.0 52.1,61.3 Q51.0,60.6 48.5,60.3 Q46.0,60.0 45.7,59.0 Q45.3,58.0 51.2,54.6 Q57.0,51.2 59.7,49.1 Q62.4,47.0 64.8,44.0 Q67.1,41.0 67.9,38.0 Q68.7,35.0 68.2,33.0 Q67.8,31.0 66.4,29.8 Q65.0,28.7 64.5,28.6 Q64.0,28.6 63.5,28.7 Q63.0,28.8 60.0,31.5 Q57.0,34.3 55.0,34.9 Q53.0,35.6 49.5,34.5 Q46.0,33.5 45.3,32.7 Q44.6,32.0 44.3,30.5 Q44.1,29.0 45.0,27.9 Q46.0,26.8 48.5,28.1 Q51.0,29.3 53.0,29.5 Q55.0,29.6 56.5,29.1 Q58.0,28.6 59.5,27.5 Q61.0,26.4 62.2,24.7 Q63.4,23.0 63.9,21.0 Q64.4,19.0 64.4,17.5 Q64.3,16.0 63.1,13.5 Z M12.2,34.0 Q13.0,33.0 14.5,32.7 Q16.0,32.3 17.5,32.7 Q19.0,33.1 20.0,34.4 Q21.0,35.7 21.1,37.9 Q21.2,40.0 23.4,41.0 Q25.6,42.0 22.8,42.6 Q20.0,43.3 16.6,42.1 Q13.3,41.0 12.2,39.0 Q11.1,37.0 11.1,36.5 Q11.2,36.0 11.3,35.5 Q11.4,35.0 12.2,34.0 Z M12.2,51.7 Q13.3,51.0 14.7,50.9 Q16.0,50.8 17.5,51.4 Q19.0,52.0 20.0,53.0 Q20.9,54.0 21.5,56.4 Q22.0,58.8 24.1,59.4 Q26.2,60.0 25.6,60.6 Q25.0,61.1 22.5,61.6 Q20.0,62.1 16.0,60.8 Q12.0,59.6 11.0,58.4 Q10.0,57.2 9.8,56.1 Q9.7,55.0 10.3,53.7 Q11.0,52.4 12.2,51.7 Z M49.0,204.5 Q47.0,204.8 44.4,207.4 Q41.8,210.0 40.7,212.5 Q39.7,215.0 39.2,218.0 Q38.6,221.0 39.2,225.0 Q39.7,229.0 40.7,230.5 Q41.7,232.0 42.9,232.6 Q44.0,233.3 45.5,232.8 Q47.0,232.4 48.5,230.7 Q50.0,229.0 52.3,223.0 Q54.6,217.0 54.5,213.0 Q54.5,209.0 54.0,207.5 Q53.5,206.0 52.2,205.1 Q51.0,204.2 49.0,204.5 Z';

export function MongolianScript({
  ready,
  reducedMotion,
  className = '',
}: MongolianScriptProps) {
  const uid = useId().replace(/:/g, '');
  const gradientId = `mongol-shimmer-${uid}`;
  const clipId = `mongol-reveal-${uid}`;

  const outlinePathRef = useRef<SVGPathElement | null>(null);
  const clipRectRef = useRef<SVGRectElement | null>(null);
  const shimmerStopRefs = useRef<(SVGStopElement | null)[]>([]);
  const shimmerTweenRef = useRef<gsap.core.Tween | null>(null);
  const hasDrawnRef = useRef(false);
  const [isHovered, setIsHovered] = useState(false);

  // Initialize hidden ink state before intro completes
  useEffect(() => {
    const outline = outlinePathRef.current;
    const clipRect = clipRectRef.current;

    if (outline) {
      const len = outline.getTotalLength();
      outline.style.strokeDasharray = `${len}`;
      outline.style.strokeDashoffset = reducedMotion ? '0' : `${len}`;
      outline.style.opacity = reducedMotion ? '0' : '0.7';
    }
    if (clipRect) {
      clipRect.setAttribute(
        'height',
        reducedMotion ? `${MONGOL_CALLIGRAPHY_HEIGHT}` : '0'
      );
    }
  }, [reducedMotion]);

  // Choreographed top-to-bottom ink-stroke draw + calligraphic fill flow
  useEffect(() => {
    if (!ready || hasDrawnRef.current) return;
    hasDrawnRef.current = true;

    const outline = outlinePathRef.current;
    const clipRect = clipRectRef.current;
    if (!outline || !clipRect) return;

    if (reducedMotion) {
      outline.style.strokeDashoffset = '0';
      outline.style.opacity = '0';
      clipRect.setAttribute('height', `${MONGOL_CALLIGRAPHY_HEIGHT}`);
      return;
    }

    const tl = gsap.timeline({ delay: 0.08 });
    tl.to(outline, {
      strokeDashoffset: 0,
      duration: 1.5,
      ease: 'power2.inOut',
    })
      .to(
        clipRect,
        {
          attr: { height: MONGOL_CALLIGRAPHY_HEIGHT },
          duration: 1.38,
          ease: 'power2.inOut',
        },
        0.16
      )
      .to(
        outline,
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

  // Subtle Champagne Gold shimmer sweep on hover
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
        className="w-px h-8 sm:h-11 mb-3 transition-colors duration-500"
        style={{
          background:
            'linear-gradient(to bottom, transparent, var(--border), transparent)',
        }}
      />

      <svg
        viewBox={MONGOL_CALLIGRAPHY_VIEWBOX}
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="w-9 sm:w-11 md:w-[48px] h-auto overflow-visible transition-transform duration-700 ease-out group-hover:scale-[1.04]"
        role="img"
        aria-label="ᠭᠠᠩᠵᠣᠷᠢᠭ"
      >
        <defs>
          <clipPath id={clipId}>
            <rect ref={clipRectRef} x="0" y="0" width="92" height="0" />
          </clipPath>

          <linearGradient id={gradientId} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop
              ref={(el) => {
                shimmerStopRefs.current[0] = el;
              }}
              offset="0%"
              stopColor="var(--ink)"
              stopOpacity="0.52"
            />
            <stop
              ref={(el) => {
                shimmerStopRefs.current[1] = el;
              }}
              offset="0%"
              stopColor="var(--accent)"
              stopOpacity="0.98"
            />
            <stop
              ref={(el) => {
                shimmerStopRefs.current[2] = el;
              }}
              offset="0%"
              stopColor="var(--ink)"
              stopOpacity="0.52"
            />
          </linearGradient>
        </defs>

        {/* Quiet, understated cursive calligraphic ink fill */}
        <path
          d={MONGOL_CALLIGRAPHY_PATH}
          fillRule="evenodd"
          clipPath={`url(#${clipId})`}
          fill={isHovered ? `url(#${gradientId})` : 'var(--ink)'}
          fillOpacity={isHovered ? 0.9 : 0.44}
          style={{ transition: 'fill-opacity 0.5s ease' }}
        />

        {/* Hairline stroke contour drawn via GSAP on intro */}
        <path
          ref={outlinePathRef}
          d={MONGOL_CALLIGRAPHY_PATH}
          fill="none"
          stroke="var(--accent)"
          strokeWidth={0.7}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>

      {/* Bottom architectural hairline rule */}
      <span
        className="w-px h-8 sm:h-11 mt-3 transition-colors duration-500"
        style={{
          background:
            'linear-gradient(to top, transparent, var(--border), transparent)',
        }}
      />
    </aside>
  );
}
