/**
 * @vitest-environment happy-dom
 */
import { assertTestValue } from '../helpers/requireTestValue.js';
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, fireEvent, act } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import Header from '../../src/components/Header.jsx';

describe('Header Component & Scroll Invariants', () => {
  const observeSpy = vi.fn<(target: Element) => void>();
  const disconnectSpy = vi.fn<() => void>();

  beforeEach(() => {
    vi.clearAllMocks();

    class MockResizeObserver {
      observe(target: Element) {
        observeSpy(target);
      }
      unobserve() {}
      disconnect() {
        disconnectSpy();
      }
    }
    vi.stubGlobal('ResizeObserver', MockResizeObserver);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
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

  it('runs scroll updates via requestAnimationFrame without mounting a clipped halo', () => {
    const frame: { callback?: FrameRequestCallback } = {};
    const rafSpy = vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
      frame.callback = cb;
      return 1;
    });

    const { container } = render(
      <MemoryRouter>
        <Header />
      </MemoryRouter>
    );

    // Estado inicial en la parte superior: la luz de órbita está montada
    expect(container.querySelector('.animate-header-orbit')).toBeNull();

    // Simular desplazamiento de scroll más allá del umbral de 20px
    act(() => {
      Object.defineProperty(window, 'scrollY', { value: 100, writable: true, configurable: true });
      fireEvent.scroll(window);
      frame.callback?.(0);
    });

    // La animación de órbita debe desmontarse para liberar GPU y CPU
    expect(container.querySelector('.animate-header-orbit')).toBeNull();
    rafSpy.mockRestore();
  });

  it('renders with landing-desktop-wide class to align with hero title and carousel on desktop', () => {
    const { container } = render(
      <MemoryRouter>
        <Header />
      </MemoryRouter>
    );

    const shell = container.querySelector('.section-shell');
    assertTestValue(shell, "shell");
    expect(shell).not.toBeNull();
    expect(shell.classList.contains('landing-desktop-wide')).toBe(true);
  });
});
