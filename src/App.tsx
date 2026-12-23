import { useCallback, useEffect, useRef, useState } from 'react';
import { CustomCursor } from './components/CustomCursor';
import { GiftGame } from './components/GiftGame';
import { HeroWordmark } from './components/HeroWordmark';
import { HiddenGiftPortal } from './components/HiddenGiftPortal';
import { HudOverlay } from './components/HudOverlay';
import { MetricsDashboard } from './components/MetricsDashboard';
import { MongolianScript } from './components/MongolianScript';
import { Preloader } from './components/Preloader';
import { SolsticeCanvas } from './components/SolsticeCanvas';
import { useReducedMotion } from './hooks/useReducedMotion';
import { useThemeTransition } from './hooks/useThemeTransition';
import { trackPageVisit } from './utils/analytics';

const CHAOS_WHISPERS = [
  'oh no. typography escaped.',
  'please return letters to their grid.',
  'the awwwards jury is watching...',
  'kerning is now a suggestion.',
  'bat them with your cursor.',
  'double-click anywhere to pretend this never happened.',
] as const;

type PageRoute = 'home' | 'gift-game' | 'metrics';

function getRouteFromHash(): PageRoute {
  if (typeof window === 'undefined') return 'home';
  const hash = window.location.hash.replace(/^#\/?/, '').toLowerCase();
  if (hash === 'gift-game') return 'gift-game';
  if (hash === 'metrics' || hash === 'stats') return 'metrics';
  return 'home';
}

export function App() {
  const reducedMotion = useReducedMotion();
  const { theme, toggleTheme, fallbackWipe } = useThemeTransition(reducedMotion);
  const [route, setRoute] = useState<PageRoute>(getRouteFromHash);
  const [solsticeEnabled, setSolsticeEnabled] = useState(true);
  const [introReady, setIntroReady] = useState(() => getRouteFromHash() !== 'home');
  const [hintDismissed, setHintDismissed] = useState(false);
  const [zeroGravity, setZeroGravity] = useState(false);
  const [giftPortalHover, setGiftPortalHover] = useState(false);
  const [chaosIndex, setChaosIndex] = useState(0);
  const lastBgTapRef = useRef(0);

  // Sync hash routing for GitHub Pages compatibility (#gift-game)
  useEffect(() => {
    const onHashChange = () => {
      const next = getRouteFromHash();
      setRoute(next);
      if (next === 'home') {
        setIntroReady(true);
      }
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  // Update document title & record privacy-friendly visit per page
  useEffect(() => {
    if (route === 'gift-game') {
      document.title = 'Gift Game — ganzo';
      trackPageVisit('/#gift-game');
    } else if (route === 'metrics') {
      document.title = 'Metrics — ganzo';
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

  const exitSubpage = useCallback(() => {
    window.location.hash = '';
    setRoute('home');
    setIntroReady(true);
  }, []);

  // Secret keyboard shortcuts on Home Page: "gift" -> Gift Game, "stats" -> Metrics
  useEffect(() => {
    if (route !== 'home') return;
    let buffer = '';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || e.key.length !== 1) return;
      buffer = (buffer + e.key.toLowerCase()).slice(-5);
      if (buffer.endsWith('gift')) {
        buffer = '';
        openGiftGame();
      } else if (buffer === 'stats') {
        buffer = '';
        openMetrics();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [route, openGiftGame, openMetrics]);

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
            {/* Left Architectural Axis: Slender Brush-Calligraphy Traditional Mongolian Script (ᠭᠠᠩᠵᠣᠷᠢᠭ) */}
            <div className="fixed left-7 sm:left-12 md:left-16 top-1/2 -translate-y-1/2 z-20">
              <MongolianScript ready={introReady} reducedMotion={reducedMotion} />
            </div>

            {/* Lower-Right Editorial Anchor: Lowercase "ganzo" Wordmark + Nearby Hidden Gift Portal */}
            <div className="fixed bottom-14 sm:bottom-16 md:bottom-20 right-7 sm:right-12 md:right-16 z-20">
              <HiddenGiftPortal
                ready={introReady}
                onOpenGame={openGiftGame}
                onHoverChange={setGiftPortalHover}
              />
              <HeroWordmark
                ready={introReady}
                reducedMotion={reducedMotion}
                zeroGravity={zeroGravity}
                suppressHover={giftPortalHover}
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
            onTriggerZeroGravity={handleToggleZeroGravity}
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
