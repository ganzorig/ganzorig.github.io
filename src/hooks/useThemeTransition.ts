import { useCallback, useEffect, useState } from 'react';

export type ThemeMode = 'dark' | 'light';

interface FallbackWipe {
  active: boolean;
  x: number;
  y: number;
  radius: number;
  color: string;
  expanded: boolean;
}

const STORAGE_KEY = 'ganzo-theme';

function getInitialTheme(): ThemeMode {
  if (typeof window === 'undefined') return 'dark';
  const stored = window.localStorage.getItem(STORAGE_KEY);
  if (stored === 'light' || stored === 'dark') return stored;
  return 'dark';
}

export function useThemeTransition(reducedMotion: boolean) {
  const [theme, setTheme] = useState<ThemeMode>(getInitialTheme);
  const [fallbackWipe, setFallbackWipe] = useState<FallbackWipe | null>(null);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
      meta.setAttribute('content', theme === 'dark' ? '#060709' : '#F4F3EF');
    }
    try {
      window.localStorage.setItem(STORAGE_KEY, theme);
    } catch {
      // Ignore storage errors in restricted contexts
    }
  }, [theme]);

  const toggleTheme = useCallback(
    (origin?: { x: number; y: number }) => {
      const nextTheme: ThemeMode = theme === 'dark' ? 'light' : 'dark';
      const x = origin?.x ?? window.innerWidth - 48;
      const y = origin?.y ?? 32;

      const maxRadius = Math.hypot(
        Math.max(x, window.innerWidth - x),
        Math.max(y, window.innerHeight - y)
      );

      if (reducedMotion) {
        setTheme(nextTheme);
        return;
      }

      const docWithTransition = document as Document & {
        startViewTransition?: (cb: () => void) => {
          ready: Promise<void>;
        };
      };

      if (typeof docWithTransition.startViewTransition === 'function') {
        const transition = docWithTransition.startViewTransition(() => {
          document.documentElement.setAttribute('data-theme', nextTheme);
          setTheme(nextTheme);
        });

        transition.ready
          .then(() => {
            document.documentElement.animate(
              {
                clipPath: [
                  `circle(0px at ${x}px ${y}px)`,
                  `circle(${maxRadius}px at ${x}px ${y}px)`,
                ],
              },
              {
                duration: 720,
                easing: 'cubic-bezier(0.65, 0, 0.35, 1)',
                pseudoElement: '::view-transition-new(root)',
              }
            );
          })
          .catch(() => {
            // Transition skipped or aborted
          });
        return;
      }

      // Graceful CSS clip-path fallback when View Transitions API is unavailable
      const targetColor = nextTheme === 'dark' ? '#060709' : '#F4F3EF';
      setFallbackWipe({
        active: true,
        x,
        y,
        radius: maxRadius,
        color: targetColor,
        expanded: false,
      });

      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          setFallbackWipe((prev) => (prev ? { ...prev, expanded: true } : null));
        });
      });

      window.setTimeout(() => {
        setTheme(nextTheme);
      }, 360);

      window.setTimeout(() => {
        setFallbackWipe(null);
      }, 760);
    },
    [theme, reducedMotion]
  );

  return { theme, toggleTheme, fallbackWipe };
}
