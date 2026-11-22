/** @vitest-environment happy-dom */
import { requireTestValue } from '../helpers/requireTestValue.js';
import { assertTestValue } from '../helpers/requireTestValue.js';
import React, { useState } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import AdminAnalyticsTabs, { readAnalyticsOrder } from '../../src/components/admin/AdminAnalyticsTabs.jsx';

const KEY = 'centronea_admin_analytics_order_v1';
function Harness() {
  const [provider, setProvider] = useState(() => readAnalyticsOrder()[0]);
  return <AdminAnalyticsTabs provider={provider} onSelect={setProvider} />;
}
beforeEach(() => localStorage.removeItem(KEY));
afterEach(() => { cleanup(); vi.restoreAllMocks(); localStorage.removeItem(KEY); });

it('starts with Vercel and restores the saved priority on remount', () => {
  const { unmount } = render(<Harness />);
  expect(screen.getAllByRole('tab').map(tab => tab.textContent)).toEqual(['▲Vercel Analytics', 'Google Analytics']);
  fireEvent.keyDown(screen.getByRole('tab', { name: 'Google Analytics' }), { key: 'ArrowLeft', altKey: true });
  expect(JSON.parse(requireTestValue(localStorage.getItem(KEY), 'saved analytics order'))).toEqual(['google', 'vercel']);
  unmount();
  render(<Harness />);
  expect(screen.getAllByRole('tab')[0].getAttribute('aria-selected')).toBe('true');
  expect(screen.getAllByRole('tab')[0].textContent).toBe('Google Analytics');
});

it.each(['mouse', 'touch'])('reorders horizontally with %s, suppresses its click and preserves vertical scrolling gestures', pointerType => {
  render(<Harness />);
  const google = screen.getByRole('tab', { name: 'Google Analytics' });
  const vercel = screen.getByRole('tab', { name: 'Vercel Analytics' });
  const googleHandle = google.querySelector('.admin-home-provider-grip');
  assertTestValue(googleHandle, "googleHandle");
  vi.spyOn(google, 'getBoundingClientRect').mockReturnValue(new DOMRect(150, 0, 150, 0));
  vi.spyOn(vercel, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 150, 0));
  const tabs = requireTestValue(google.parentElement, 'analytics tabs');
  vi.spyOn(tabs, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 300, 0));
  const down = { pointerId: 1, pointerType, button: 0, isPrimary: true, clientX: 220, clientY: 200 };
  fireEvent.pointerDown(googleHandle, down);
  fireEvent.pointerMove(googleHandle, { ...down, clientX: 100 });
  fireEvent.pointerUp(googleHandle, { ...down, clientX: 100 });
  fireEvent.click(google, { detail: 1 });
  expect(JSON.parse(requireTestValue(localStorage.getItem(KEY), 'saved analytics order'))).toEqual(['google', 'vercel']);
  expect(screen.getAllByRole('tab')[0]).toBe(google);
  expect(google.getAttribute('aria-selected')).toBe('true');
  // Una acción vertical o cancelada conserva el orden confirmado.
  fireEvent.pointerDown(googleHandle, down);
  fireEvent.pointerMove(googleHandle, { ...down, clientX: 225, clientY: 300 });
  fireEvent.pointerCancel(googleHandle, { ...down, clientX: 225, clientY: 300 });
  expect(JSON.parse(requireTestValue(localStorage.getItem(KEY), 'saved analytics order'))).toEqual(['google', 'vercel']);
  fireEvent.pointerDown(googleHandle, down);
  fireEvent.pointerMove(googleHandle, { ...down, clientX: 340 });
  fireEvent.pointerCancel(googleHandle, { ...down, clientX: 340 });
  expect(JSON.parse(requireTestValue(localStorage.getItem(KEY), 'saved analytics order'))).toEqual(['google', 'vercel']);
});

it('ignores invalid saved data and works when localStorage is unavailable', () => {
  localStorage.setItem(KEY, '["google","google"]');
  expect(readAnalyticsOrder()).toEqual(['vercel', 'google']);
  vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('blocked'); });
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('blocked'); });
  render(<Harness />);
  fireEvent.keyDown(screen.getByRole('tab', { name: 'Google Analytics' }), { key: 'ArrowLeft', altKey: true });
  expect(screen.getAllByRole('tab')[0].textContent).toBe('Google Analytics');
});
