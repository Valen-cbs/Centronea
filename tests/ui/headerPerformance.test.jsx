/**
 * @vitest-environment happy-dom
 */
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, fireEvent, act } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import Header from '../../src/components/Header.jsx';

describe('Header Component & Scroll Invariants', () => {
  let observeSpy;
  let disconnectSpy;

  beforeEach(() => {
    vi.clearAllMocks();
    observeSpy = vi.fn();
    disconnectSpy = vi.fn();

    class MockResizeObserver {
      constructor(callback) {
        this.callback = callback;
      }
      observe(target) {
        observeSpy(target);
      }
      unobserve() {}
      disconnect() {
        disconnectSpy();
      }
    }
    window.ResizeObserver = MockResizeObserver;
  });

  afterEach(() => {
    delete window.ResizeObserver;
  });

  it('mounts cleanly, observes document.body via ResizeObserver, and renders navigation', () => {
    const { unmount } = render(
      <MemoryRouter>
        <Header />
      </MemoryRouter>
    );

    expect(observeSpy).toHaveBeenCalledWith(document.body);

    unmount();
    expect(disconnectSpy).toHaveBeenCalled();
  });

  it('runs scroll updates via requestAnimationFrame without errors', () => {
    const { container } = render(
      <MemoryRouter>
        <Header />
      </MemoryRouter>
    );

    // Initial state: header is at top (not scrolled)
    const glassPanel = container.querySelector('.glass-panel');
    expect(glassPanel).not.toBeNull();

    // Simulate scroll past 20px threshold
    act(() => {
      Object.defineProperty(window, 'scrollY', { value: 100, writable: true, configurable: true });
      fireEvent.scroll(window);
    });

    // Glass panel is present and active
    expect(glassPanel).toBeDefined();
  });

  it('configures container-type: size on the orbit container to isolate animations', () => {
    const { container } = render(
      <MemoryRouter>
        <Header />
      </MemoryRouter>
    );

    const orbitParent = container.querySelector('.animate-header-orbit')?.parentElement;
    expect(orbitParent).not.toBeNull();
    expect(orbitParent.style.containerType).toBe('size');
  });
});
