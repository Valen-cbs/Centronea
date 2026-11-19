import React, { createContext, useContext, useEffect, useLayoutEffect, useState, useCallback, useRef } from 'react';
import type { PropsWithChildren } from 'react';
import { flushSync } from 'react-dom';
import './theme-transition.css';

type ThemeToggleEvent = { currentTarget?: Element | null };
interface ThemeContextValue { theme: string; toggleTheme(event?: ThemeToggleEvent | null): void }

const ThemeContext = createContext<ThemeContextValue>({ theme: 'light', toggleTheme: (_event = null) => {} });
const TRANSITION_DURATION = 300;

export function ThemeProvider({ children }: PropsWithChildren) {
  const [theme, setTheme] = useState(() => {
    try {
      return localStorage.getItem('centronea_theme') || 'light';
    } catch {
      return 'light';
    }
  });
  const themeRef = useRef(theme);
  const transitionRef = useRef<ViewTransition | null>(null);
  const transitionIdRef = useRef(0);
  const fallbackTimerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const settleFrameRef = useRef<number | null>(null);

  useLayoutEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
  }, [theme]);

  useEffect(() => {
    try { localStorage.setItem('centronea_theme', theme); } catch {}
  }, [theme]);

  useEffect(() => () => {
    transitionIdRef.current += 1;
    transitionRef.current?.skipTransition();
    clearTimeout(fallbackTimerRef.current);
    if (settleFrameRef.current !== null) cancelAnimationFrame(settleFrameRef.current);
    document.documentElement.classList.remove('theme-reveal', 'theme-color-transition', 'theme-palette-settling');
  }, []);

  const toggleTheme = useCallback((event?: ThemeToggleEvent | null) => {
    const root = document.documentElement;
    const transitionId = ++transitionIdRef.current;
    const nextTheme = themeRef.current === 'dark' ? 'light' : 'dark';
    themeRef.current = nextTheme;

    transitionRef.current?.skipTransition();
    transitionRef.current = null;
    clearTimeout(fallbackTimerRef.current);
    if (settleFrameRef.current !== null) cancelAnimationFrame(settleFrameRef.current);
    root.classList.remove('theme-reveal', 'theme-color-transition');

    const releasePalette = () => {
      // Paint the live page once before restoring controls' own transitions.
      settleFrameRef.current = requestAnimationFrame(() => {
        settleFrameRef.current = requestAnimationFrame(() => {
          if (transitionIdRef.current !== transitionId) return;
          root.classList.remove('theme-palette-settling');
          settleFrameRef.current = null;
        });
      });
    };

    const updateTheme = () => {
      // A skipped transition still invokes its callback; older toggles must not win.
      if (transitionIdRef.current !== transitionId) return;
      // The palette must already match when React commits the new toggle icon.
      root.classList.toggle('dark', nextTheme === 'dark');
      flushSync(() => setTheme(nextTheme));
    };

    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      root.classList.add('theme-palette-settling');
      updateTheme();
      releasePalette();
      return;
    }

    const startColorTransition = () => {
      root.classList.remove('theme-palette-settling');
      root.classList.add('theme-color-transition');
      updateTheme();
      fallbackTimerRef.current = setTimeout(() => {
        root.classList.remove('theme-color-transition');
      }, TRANSITION_DURATION);
    };

    if (typeof document.startViewTransition !== 'function') {
      startColorTransition();
      return;
    }

    const rect = event?.currentTarget?.getBoundingClientRect?.();
    const x = rect ? rect.left + rect.width / 2 : window.innerWidth / 2;
    const y = rect ? rect.top + rect.height / 2 : window.innerHeight / 2;
    // Cover the antialiased edge beyond the furthest corner before handoff.
    const radius = Math.ceil(Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y))) + 4;
    root.style.setProperty('--theme-reveal-x', `${x}px`);
    root.style.setProperty('--theme-reveal-y', `${y}px`);
    root.style.setProperty('--theme-reveal-radius', `${radius}px`);
    root.classList.add('theme-reveal', 'theme-palette-settling');

    try {
      const transition = document.startViewTransition(updateTheme);
      transitionRef.current = transition;
      // Hidden tabs or another navigation may skip the visual animation.
      transition.ready.catch(() => {});
      transition.finished.catch(() => {}).finally(() => {
        if (transitionIdRef.current !== transitionId) return;
        transitionRef.current = null;
        root.classList.remove('theme-reveal');
        releasePalette();
      });
    } catch {
      root.classList.remove('theme-reveal');
      startColorTransition();
    }
  }, []);

  const value = React.useMemo(() => ({ theme, toggleTheme }), [theme, toggleTheme]);

  return (
    <ThemeContext.Provider value={value}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  return useContext(ThemeContext);
}
