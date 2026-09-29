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

  it('runs scroll updates via requestAnimationFrame and unmounts orbit light when scrolled past 20px', () => {
    let rafCallback = null;
    const rafSpy = vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
      rafCallback = cb;
      return 1;
    });

    const { container } = render(
      <MemoryRouter>
        <Header />
      </MemoryRouter>
    );

    // Estado inicial en la parte superior: la luz de órbita está montada
    expect(container.querySelector('.animate-header-orbit')).not.toBeNull();

    // Simular desplazamiento de scroll más allá del umbral de 20px
    act(() => {
      Object.defineProperty(window, 'scrollY', { value: 100, writable: true, configurable: true });
      fireEvent.scroll(window);
      if (rafCallback) {
        rafCallback();
      }
    });

    // La animación de órbita debe desmontarse para liberar GPU y CPU
    expect(container.querySelector('.animate-header-orbit')).toBeNull();
    rafSpy.mockRestore();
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

  it('renders with landing-desktop-wide class to align with hero title and carousel on desktop', () => {
    const { container } = render(
      <MemoryRouter>
        <Header />
      </MemoryRouter>
    );

    const shell = container.querySelector('.section-shell');
    expect(shell).not.toBeNull();
    expect(shell.classList.contains('landing-desktop-wide')).toBe(true);
  });
});
