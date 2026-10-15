/** @vitest-environment happy-dom */
import React from 'react';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import CentroAIPeekingRobot from '../../src/components/CentroAIPeekingRobot.jsx';

vi.mock('framer-motion', async (importOriginal) => {
  const actual = await importOriginal();
  return { ...actual, AnimatePresence: ({ children }) => children };
});

beforeEach(() => {
  vi.useFakeTimers();
  sessionStorage.clear();
  Object.defineProperty(document, 'hidden', { configurable: true, value: false });
});
afterEach(() => { cleanup(); vi.useRealTimers(); sessionStorage.clear(); });
const mount = () => render(<MemoryRouter><CentroAIPeekingRobot /></MemoryRouter>);

it('waits ten seconds even on hover, then repeats at ten-second intervals', () => {
  const { container } = mount();
  fireEvent.mouseEnter(container.firstChild);
  act(() => vi.advanceTimersByTime(9999));
  expect(screen.queryByText(/¡Psst!/)).toBeNull();
  act(() => vi.advanceTimersByTime(1));
  expect(screen.getByText(/¡Psst!/)).toBeTruthy();
  act(() => vi.advanceTimersByTime(9999));
  expect(screen.queryByText(/¡Mirá qué naves!/)).toBeNull();
  act(() => vi.advanceTimersByTime(1));
  expect(screen.getByText(/¡Mirá qué naves!/)).toBeTruthy();
});

it('does not schedule greetings after interaction in the current session', () => {
  sessionStorage.setItem('centroai_peek_has_interacted', 'true');
  mount();
  act(() => vi.advanceTimersByTime(60000));
  expect(screen.queryByText(/¡Psst!|¡Hola!|¡Mirá/)).toBeNull();
});

it('waits a full interval after returning to a hidden tab', () => {
  mount();
  act(() => vi.advanceTimersByTime(9000));
  Object.defineProperty(document, 'hidden', { configurable: true, value: true });
  fireEvent(document, new Event('visibilitychange'));
  act(() => vi.advanceTimersByTime(60000));
  Object.defineProperty(document, 'hidden', { configurable: true, value: false });
  fireEvent(document, new Event('visibilitychange'));
  act(() => vi.advanceTimersByTime(9999));
  expect(screen.queryByText(/¡Mirá qué naves!/)).toBeNull();
  act(() => vi.advanceTimersByTime(1));
  expect(screen.getByText(/¡Mirá qué naves!/)).toBeTruthy();
});
