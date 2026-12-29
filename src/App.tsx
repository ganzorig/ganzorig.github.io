import { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import { CustomCursor } from './components/CustomCursor';
import { GiftGame } from './components/GiftGame';
import { HeroWordmark } from './components/HeroWordmark';
import { HiddenGiftPortal } from './components/HiddenGiftPortal';
import { HiddenHolidayPortal } from './components/HiddenHolidayPortal';
import { HudOverlay } from './components/HudOverlay';
import { MetricsDashboard } from './components/MetricsDashboard';
import { MongolianScript } from './components/MongolianScript';
import { Preloader } from './components/Preloader';
import { SolsticeCanvas } from './components/SolsticeCanvas';
import { useReducedMotion } from './hooks/useReducedMotion';
import { useThemeTransition } from './hooks/useThemeTransition';
import { trackPageVisit } from './utils/analytics';

const HolidayShowcase = lazy(() => import('./holidays/HolidayShowcase'));

const CHAOS_WHISPERS = [
  'oh no. typography escaped.',
  'please return letters to their grid.',
  'the awwwards jury is watching...',
  'kerning is now a suggestion.',
  'bat them with your cursor.',
  'double-click anywhere to pretend this never happened.',
] as const;

type PageRoute = 'home' | 'gift-game' | 'metrics' | 'holidays' | 'new-year';

function getRouteFromLocation(): PageRoute {
  if (typeof window === 'undefined') return 'home';
  const path = window.location.pathname.replace(/^\/+|\/+$/g, '').toLowerCase();
  if (path === 'new-year' || path === 'happy-new-year' || path === 'newyear') return 'new-year';
  if (path === 'holidays') return 'holidays';
  const hash = window.location.hash.replace(/^#\/?/, '').toLowerCase();
  if (hash === 'gift-game') return 'gift-game';
  if (hash === 'metrics' || hash === 'stats') return 'metrics';
  if (hash === 'new-year' || hash === 'happy-new-year' || hash === 'newyear') return 'new-year';
  if (hash === 'holidays') return 'holidays';
  return 'home';
}

export function App() {
  const reducedMotion = useReducedMotion();
  const { theme, toggleTheme, fallbackWipe } = useThemeTransition(reducedMotion);
  const [route, setRoute] = useState<PageRoute>(getRouteFromLocation);
  const [solsticeEnabled, setSolsticeEnabled] = useState(true);
  const [introReady, setIntroReady] = useState(() => getRouteFromLocation() !== 'home');
  const [hintDismissed, setHintDismissed] = useState(false);
  const [zeroGravity, setZeroGravity] = useState(false);
  const [chaosIndex, setChaosIndex] = useState(0);
  const lastBgTapRef = useRef(0);

  // Sync hash & popstate routing for GitHub Pages compatibility (#gift-game, #holidays, #new-year)
  useEffect(() => {
    const onRouteChange = () => {
      const next = getRouteFromLocation();
      setRoute(next);
      if (next === 'home') {
        setIntroReady(true);
      }
    };
    window.addEventListener('hashchange', onRouteChange);
    window.addEventListener('popstate', onRouteChange);
    return () => {
      window.removeEventListener('hashchange', onRouteChange);
      window.removeEventListener('popstate', onRouteChange);
    };
  }, []);

  // Update document title & record privacy-friendly visit per page
  useEffect(() => {
    if (route === 'gift-game') {
      document.title = 'Gift Game — ganzo';
      trackPageVisit('/#gift-game');
    } else if (route === 'metrics') {
      document.title = 'Metrics — ganzo';
    } else if (route === 'new-year') {
      document.title = 'Happy New Year';
      trackPageVisit('/new-year');
    } else if (route === 'holidays') {
      document.title = 'Happy Holidays';
      trackPageVisit('/holidays');
    } else {
      document.title = 'ganzo — Ganzorig Bayarsaikhan';
      trackPageVisit('/');
    }
  }, [route]);

  const openGiftGame = useCallback(() => {
    setZeroGravity(false);
    window.location.hash = 'gift-game';
    setRoute('gift-game');
  }, []);

  const openMetrics = useCallback(() => {
    setZeroGravity(false);
    window.location.hash = 'metrics';
    setRoute('metrics');
  }, []);

  const openHolidays = useCallback(() => {
    setZeroGravity(false);
    window.location.hash = 'holidays';
    setRoute('holidays');
  }, []);

  const openNewYear = useCallback(() => {
    setZeroGravity(false);
    window.location.hash = 'new-year';
    setRoute('new-year');
  }, []);

  const exitSubpage = useCallback(() => {
    if (window.location.pathname !== '/') {
      window.history.pushState({}, '', '/');
    }
    window.location.hash = '';
    setRoute('home');
    setIntroReady(true);
  }, []);

  // Secret keyboard shortcuts on Home Page: "gift" -> Gift Game, "stats" -> Metrics, "tree"/"holidays" -> Holidays, "newyear" -> Happy New Year
  useEffect(() => {
    if (route !== 'home') return;
    let buffer = '';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || e.key.length !== 1) return;
      buffer = (buffer + e.key.toLowerCase()).slice(-8);
      if (buffer.endsWith('gift')) {
        buffer = '';
        openGiftGame();
      } else if (buffer.endsWith('stats')) {
        buffer = '';
        openMetrics();
      } else if (buffer.endsWith('newyear') || buffer.endsWith('2027')) {
        buffer = '';
        openNewYear();
      } else if (buffer.endsWith('tree') || buffer.endsWith('holidays')) {
        buffer = '';
        openHolidays();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [route, openGiftGame, openMetrics, openHolidays, openNewYear]);

  const handleIntroComplete = useCallback(() => {
    setIntroReady(true);
  }, []);

  const handleFirstBloom = useCallback(() => {
    setHintDismissed(true);
  }, []);

  const handleToggleSolstice = useCallback(() => {
    setSolsticeEnabled((prev) => !prev);
  }, []);

  const handleToggleZeroGravity = useCallback(() => {
    if (reducedMotion) return;
    setZeroGravity((prev) => {
      if (!prev) setChaosIndex(0);
      return !prev;
    });
  }, [reducedMotion]);

  const handleRestoreGravity = useCallback(() => {
    setZeroGravity(false);
  }, []);

  const handleLetterCollision = useCallback(() => {
    setChaosIndex((prev) => (prev + 1) % CHAOS_WHISPERS.length);
  }, []);

  if (route === 'holidays' || route === 'new-year') {
    return (
      <Suspense
        fallback={
          <div className="w-full h-[100dvh] bg-[#04060a] flex items-center justify-center font-mono text-xs tracking-[0.14em] uppercase text-[#e6c88a]/75">
            Lighting the winter night…
          </div>
        }
      >
        <HolidayShowcase
          headline={route === 'new-year' ? 'Happy New Year' : 'Happy Holidays'}
          onExit={exitSubpage}
        />
      </Suspense>
    );
  }

  return (
    <div
      className="relative w-full h-[100dvh] overflow-hidden"
      onDoubleClick={() => {
        if (route === 'home' && zeroGravity) setZeroGravity(false);
      }}
      onPointerUp={(e) => {
        if (e.pointerType === 'mouse' || route !== 'home' || !zeroGravity) return;
        const now = performance.now();
        if (now - lastBgTapRef.current < 360) {
          lastBgTapRef.current = 0;
          setZeroGravity(false);
        } else {
          lastBgTapRef.current = now;
        }
      }}
    >
      {/* Shared Interactive WebGL Aurora & Frost Backdrop */}
      <SolsticeCanvas
        theme={theme}
        solsticeEnabled={solsticeEnabled}
        reducedMotion={reducedMotion}
        onFirstBloom={handleFirstBloom}
      />

      {/* Architectural hairline frame on Home Page only (avoids cutting across subpage headers) */}
      {route === 'home' && (
        <div
          aria-hidden="true"
          className="hairline-frame fixed inset-3 sm:inset-5 md:inset-6 z-10 pointer-events-none rounded-[2px]"
        />
      )}

      {route === 'gift-game' ? (
        <GiftGame theme={theme} onExit={exitSubpage} />
      ) : route === 'metrics' ? (
        <MetricsDashboard onExit={exitSubpage} />
      ) : (
        <>
          {/* Asymmetric Editorial Spatial Stage */}
          <main className="relative z-20 w-full h-full pointer-events-none">
            {/* Left Architectural Axis: Mongolian Script + Christmas Tree Portal + Gift Unwrap Portal */}
            <div className="fixed left-7 sm:left-12 md:left-16 top-1/2 -translate-y-1/2 z-20 flex flex-col items-center">
              <MongolianScript ready={introReady} reducedMotion={reducedMotion} />
              <HiddenHolidayPortal ready={introReady} onOpenHolidays={openHolidays} />
              <HiddenGiftPortal ready={introReady} onOpenGame={openGiftGame} />
            </div>

            {/* Lower-Right Editorial Anchor: Lowercase "ganzo" Wordmark */}
            <div className="fixed bottom-14 sm:bottom-16 md:bottom-20 right-7 sm:right-12 md:right-16 z-20">
              <HeroWordmark
                ready={introReady}
                reducedMotion={reducedMotion}
                zeroGravity={zeroGravity}
                onToggleZeroGravity={handleToggleZeroGravity}
                onLetterCollision={handleLetterCollision}
              />
            </div>
          </main>

          {/* Floating Corner Micro-HUD */}
          <HudOverlay
            theme={theme}
            solsticeEnabled={solsticeEnabled}
            hintDismissed={hintDismissed}
            zeroGravity={zeroGravity}
            chaosMessage={CHAOS_WHISPERS[chaosIndex]}
            ready={introReady}
            onToggleTheme={toggleTheme}
            onToggleSolstice={handleToggleSolstice}
            onRestoreGravity={handleRestoreGravity}
          />

          {/* Choreographed Minimal Preloader */}
          <Preloader reducedMotion={reducedMotion} onComplete={handleIntroComplete} />

          {/* Desktop Tactile Custom Cursor */}
          <CustomCursor reducedMotion={reducedMotion} />
        </>
      )}

      {/* Graceful CSS fallback circular wipe for browsers without View Transitions API */}
      {fallbackWipe?.active && (
        <div
          aria-hidden="true"
          className="theme-wipe-fallback"
          style={{
            backgroundColor: fallbackWipe.color,
            clipPath: fallbackWipe.expanded
              ? `circle(${fallbackWipe.radius}px at ${fallbackWipe.x}px ${fallbackWipe.y}px)`
              : `circle(0px at ${fallbackWipe.x}px ${fallbackWipe.y}px)`,
          }}
        />
      )}

      {/* Animated SVG <feTurbulence> Film Grain Overlay (3–4% opacity) */}
      <svg
        aria-hidden="true"
        className="film-grain-layer"
        xmlns="http://www.w3.org/2000/svg"
      >
        <filter id="obsidian-solstice-grain">
          <feTurbulence
            type="fractalNoise"
            baseFrequency="0.78"
            numOctaves="3"
            stitchTiles="stitch"
          />
          <feColorMatrix type="saturate" values="0" />
        </filter>
        <rect width="100%" height="100%" filter="url(#obsidian-solstice-grain)" />
      </svg>
    </div>
  );
}

export default App;
