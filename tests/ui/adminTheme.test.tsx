/** @vitest-environment happy-dom */
import { requireTestValue } from '../helpers/requireTestValue.js';
import React from 'react';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import AdminHeader from '../../src/components/admin/AdminHeader.jsx';
import { ThemeProvider, useTheme } from '../../src/contexts/ThemeContext.jsx';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
  localStorage.removeItem('centronea_theme');
  document.documentElement.classList.remove('dark');
  Reflect.deleteProperty(document, 'startViewTransition');
});

function ThemeControl() {
  const { theme, toggleTheme } = useTheme();
  return <button type="button" onClick={toggleTheme}>{theme}</button>;
}

function mockTransitions() {
  const transitions: { update: ViewTransitionUpdateCallback; finish: () => void; skipTransition: () => void }[] = [];
  const start = vi.fn((update: ViewTransitionUpdateCallback) => {
    const { promise: finished, resolve: finish } = Promise.withResolvers<void>();
    const skipTransition = vi.fn();
    transitions.push({ update, finish, skipTransition });
    return { ready: Promise.resolve(), finished, skipTransition };
  });
  Object.defineProperty(document, 'startViewTransition', { configurable: true, value: start });
  return transitions;
}
it('conserva el botón original de luna y sol únicamente en el inicio del admin', () => {
  localStorage.setItem('centronea_theme', 'dark');
  const { container, rerender } = render(<MemoryRouter><ThemeProvider><AdminHeader adminView="home" showInventoryViews={false} showThemeToggle /></ThemeProvider></MemoryRouter>);
  expect(container.querySelector('.admin-theme-toggle .lucide-sun')).not.toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Cambiar a modo claro' }));
  expect(localStorage.getItem('centronea_theme')).toBe('light');
  expect(container.querySelector('.admin-theme-toggle .lucide-moon')).not.toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Cambiar a modo oscuro' }));
  expect(localStorage.getItem('centronea_theme')).toBe('dark');
  for (const view of ['catalog', 'sold', 'trash', null]) {
    rerender(<MemoryRouter><ThemeProvider><AdminHeader adminView={view} showInventoryViews={false} showThemeToggle /></ThemeProvider></MemoryRouter>);
    expect(container.querySelector('.admin-theme-toggle')).toBeNull();
  }
});

it('reveals the theme from the toggle and cleans up after the native animation', async () => {
  const transitions = mockTransitions();
  render(<ThemeProvider><ThemeControl /></ThemeProvider>);
  const button = screen.getByRole('button', { name: 'light' });
  vi.spyOn(button, 'getBoundingClientRect').mockReturnValue(new DOMRect(100, 20, 40, 40));
  fireEvent.click(button);
  expect(document.documentElement.style.getPropertyValue('--theme-reveal-x')).toBe('120px');
  expect(document.documentElement.style.getPropertyValue('--theme-reveal-y')).toBe('40px');
  expect(document.documentElement.classList.contains('theme-reveal')).toBe(true);
  await act(async () => transitions[0].update());
  expect(button.textContent).toBe('dark');
  expect(document.documentElement.classList.contains('dark')).toBe(true);
  await act(async () => transitions[0].finish());
  expect(document.documentElement.classList.contains('theme-reveal')).toBe(false);
});

it('commits the document palette before descendants measure the new theme', async () => {
  const transitions = mockTransitions();
  const onCommit = vi.fn();
  function PaletteObserver() {
    const { theme } = useTheme();
    React.useLayoutEffect(() => onCommit({ theme, dark: document.documentElement.classList.contains('dark') }), [theme]);
    return null;
  }
  render(<ThemeProvider><ThemeControl /><PaletteObserver /></ThemeProvider>);
  fireEvent.click(screen.getByRole('button', { name: 'light' }));
  await act(async () => transitions[0].update());
  expect(onCommit).toHaveBeenLastCalledWith({ theme: 'dark', dark: true });
  await act(async () => transitions[0].finish());
});

it('covers every viewport corner and settles the live page before restoring local transitions', async () => {
  const frames: FrameRequestCallback[] = [];
  vi.spyOn(window, 'requestAnimationFrame').mockImplementation(callback => { frames.push(callback); return frames.length; });
  const transitions = mockTransitions();
  render(<ThemeProvider><ThemeControl /></ThemeProvider>);
  const button = screen.getByRole('button', { name: 'light' });
  vi.spyOn(button, 'getBoundingClientRect').mockReturnValue(new DOMRect(20, 20, 40, 40));
  fireEvent.click(button);
  const radius = Number.parseFloat(document.documentElement.style.getPropertyValue('--theme-reveal-radius'));
  expect(radius).toBeGreaterThan(Math.hypot(window.innerWidth - 40, window.innerHeight - 40));
  await act(async () => {
    transitions[0].update();
    transitions[0].finish();
  });
  expect(document.documentElement.classList.contains('theme-reveal')).toBe(false);
  expect(document.documentElement.classList.contains('theme-palette-settling')).toBe(true);
  act(() => requireTestValue(frames.shift(), 'animation callback')(0));
  expect(document.documentElement.classList.contains('theme-palette-settling')).toBe(true);
  act(() => requireTestValue(frames.shift(), 'animation callback')(0));
  expect(document.documentElement.classList.contains('theme-palette-settling')).toBe(false);
});

it('keeps the last choice when rapid toggles skip callbacks still waiting to run', async () => {
  const transitions = mockTransitions();
  render(<ThemeProvider><ThemeControl /></ThemeProvider>);
  const button = screen.getByRole('button', { name: 'light' });
  fireEvent.click(button);
  fireEvent.click(button);
  expect(transitions[0].skipTransition).toHaveBeenCalledOnce();
  await act(async () => {
    transitions[1].update();
    transitions[0].update();
    transitions[0].finish();
  });
  expect(document.documentElement.classList.contains('dark')).toBe(false);
  expect(localStorage.getItem('centronea_theme')).toBe('light');
  expect(document.documentElement.classList.contains('theme-reveal')).toBe(true);
  await act(async () => transitions[1].finish());
  expect(document.documentElement.classList.contains('theme-reveal')).toBe(false);
});

it('uses a 300ms color transition if native transitions are unavailable', () => {
  vi.useFakeTimers();
  render(<ThemeProvider><ThemeControl /></ThemeProvider>);
  fireEvent.click(screen.getByRole('button', { name: 'light' }));
  expect(document.documentElement.classList.contains('dark')).toBe(true);
  expect(document.documentElement.classList.contains('theme-color-transition')).toBe(true);
  act(() => vi.advanceTimersByTime(300));
  expect(document.documentElement.classList.contains('theme-color-transition')).toBe(false);
});

it('changes the theme immediately when reduced motion is requested', () => {
  mockTransitions();
  vi.stubGlobal('matchMedia', vi.fn(() => ({ matches: true })));
  render(<ThemeProvider><ThemeControl /></ThemeProvider>);
  fireEvent.click(screen.getByRole('button', { name: 'light' }));
  expect(document.documentElement.classList.contains('dark')).toBe(true);
  expect(document.startViewTransition).not.toHaveBeenCalled();
  expect(document.documentElement.classList.contains('theme-reveal')).toBe(false);
  expect(document.documentElement.classList.contains('theme-color-transition')).toBe(false);
});

it('cleans up skipped native animations and pending work when unmounted', async () => {
  const transitions = mockTransitions();
  const { unmount } = render(<ThemeProvider><ThemeControl /></ThemeProvider>);
  fireEvent.click(screen.getByRole('button', { name: 'light' }));
  unmount();
  expect(transitions[0].skipTransition).toHaveBeenCalledOnce();
  expect(document.documentElement.classList.contains('theme-reveal')).toBe(false);
  await act(async () => {
    transitions[0].update();
    transitions[0].finish();
  });
  expect(document.documentElement.classList.contains('dark')).toBe(false);
  expect(localStorage.getItem('centronea_theme')).toBe('light');
});
