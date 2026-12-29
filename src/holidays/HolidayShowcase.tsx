import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useReducedMotion } from '../hooks/useReducedMotion';
import type { LightingMood, SecretOrnamentId } from './types';
import { HolidaySceneController } from './scene/HolidaySceneController';
import { HolidayTypography } from './components/HolidayTypography';
import { HolidayHud } from './components/HolidayHud';
import { SecretGreetingCard } from './components/SecretGreetingCard';
import './holidays.css';

interface HolidayShowcaseProps {
  headline?: string;
  onExit?: () => void;
}

function detectDefaultHeadline(): string {
  if (typeof window === 'undefined') return 'Happy Holidays';
  const path = window.location.pathname.replace(/^\/+|\/+$/g, '').toLowerCase();
  const hash = window.location.hash.replace(/^#\/?/, '').toLowerCase();
  if (
    path === 'new-year' ||
    path === 'happy-new-year' ||
    path === 'newyear' ||
    hash === 'new-year' ||
    hash === 'happy-new-year' ||
    hash === 'newyear'
  ) {
    return 'Happy New Year';
  }
  return 'Happy Holidays';
}

export function HolidayShowcase({ headline, onExit }: HolidayShowcaseProps) {
  const reducedMotion = useReducedMotion();
  const mountRef = useRef<HTMLDivElement>(null);
  const controllerRef = useRef<HolidaySceneController | null>(null);

  const resolvedHeadline = useMemo(
    () => headline ?? detectDefaultHeadline(),
    [headline]
  );
  const isNewYear = resolvedHeadline.toLowerCase().includes('new year');

  const [mood, setMood] = useState<LightingMood>('midnight-aurora');
  const [phase, setPhase] = useState<'building' | 'finale' | 'interactive'>(
    reducedMotion ? 'interactive' : 'building'
  );
  const [titleVisible, setTitleVisible] = useState<boolean>(reducedMotion);
  const [revealKey, setRevealKey] = useState(0);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [uiHidden, setUiHidden] = useState(false);
  const [blizzardActive, setBlizzardActive] = useState(false);
  const [wishCount, setWishCount] = useState(0);
  const [hoveringOrnament, setHoveringOrnament] = useState(false);
  const [activeSecret, setActiveSecret] = useState<SecretOrnamentId | null>(null);
  const [foundSecrets, setFoundSecrets] = useState<SecretOrnamentId[]>([]);

  // Ensure normal cursor is always visible on the 3D canvas (even if arriving from home page custom cursor)
  useEffect(() => {
    document.body.classList.remove('has-custom-cursor');
    document.documentElement.setAttribute('data-theme', 'dark');
  }, []);

  // Mount Three.js + GSAP controller
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const controller = new HolidaySceneController(
      container,
      reducedMotion,
      {
        onPhaseChange: (nextPhase) => setPhase(nextPhase),
        onFinaleReveal: () => {
          setTitleVisible(true);
          setRevealKey((k) => k + 1);
        },
        onWishCountChange: (count) => setWishCount(count),
        onBlizzardChange: (active) => setBlizzardActive(active),
        onOrnamentHoverChange: (hovering) => setHoveringOrnament(hovering),
        onSecretOrnamentFound: (id) => {
          setFoundSecrets((prev) => (prev.includes(id) ? prev : [...prev, id]));
          setActiveSecret(id);
        },
      },
      isNewYear
    );

    controllerRef.current = controller;

    return () => {
      controller.dispose();
      controllerRef.current = null;
    };
  }, [reducedMotion, isNewYear]);

  const handleSelectMood = useCallback((nextMood: LightingMood) => {
    setMood(nextMood);
    controllerRef.current?.setMood(nextMood);
  }, []);

  const handleToggleSound = useCallback(() => {
    setSoundEnabled((prev) => {
      const next = !prev;
      controllerRef.current?.setSoundEnabled(next);
      return next;
    });
  }, []);

  const handleReplay = useCallback(() => {
    setActiveSecret(null);
    setTitleVisible(false);
    setPhase('building');
    controllerRef.current?.replayIntro();
  }, []);

  const handleToggleHideUi = useCallback(() => {
    setUiHidden((prev) => !prev);
  }, []);

  const handleBlizzardPress = useCallback((active: boolean) => {
    controllerRef.current?.setBlizzardFromUI(active);
  }, []);

  const handleCloseSecret = useCallback(() => {
    setActiveSecret(null);
  }, []);

  return (
    <main
      className="holiday-root"
      style={{
        cursor: hoveringOrnament ? 'pointer' : phase === 'interactive' ? 'grab' : 'default',
      }}
    >
      {/* Fullscreen Three.js WebGL Stage */}
      <div
        ref={mountRef}
        id="holiday-webgl-canvas"
        className="absolute inset-0 w-full h-full"
        aria-label={
          isNewYear
            ? 'Interactive 3D Happy New Year winter showcase'
            : 'Interactive 3D winter holiday showcase'
        }
        role="img"
      />

      {/* Editorial Finale Reveal ("Happy Holidays" on /holidays, "Happy New Year" on /new-year) */}
      <HolidayTypography
        headline={resolvedHeadline}
        visible={titleVisible}
        revealKey={revealKey}
        mood={mood}
        reducedMotion={reducedMotion}
      />

      {/* iOS Liquid Glass Interactive Controller HUD */}
      <HolidayHud
        mood={mood}
        phase={phase}
        soundEnabled={soundEnabled}
        uiHidden={uiHidden}
        blizzardActive={blizzardActive}
        wishCount={wishCount}
        onSelectMood={handleSelectMood}
        onToggleSound={handleToggleSound}
        onReplay={handleReplay}
        onToggleHideUi={handleToggleHideUi}
        onBlizzardPress={handleBlizzardPress}
        onExit={onExit}
      />

      {/* Special Greeting Card revealed when Ella's or Amelia's hidden ornament is clicked */}
      <SecretGreetingCard
        activeId={activeSecret}
        foundIds={foundSecrets}
        isNewYear={isNewYear}
        onClose={handleCloseSecret}
      />
    </main>
  );
}

export default HolidayShowcase;
