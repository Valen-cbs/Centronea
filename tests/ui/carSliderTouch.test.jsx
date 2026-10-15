/**
 * @vitest-environment happy-dom
 */
import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import CarCardSlider from '../../src/components/CarCardSlider.jsx';

describe('CarCardSlider Touch & Gesture Invariants (120fps Mobile UX)', () => {
  const samplePhotos = [
    'https://r2.centronea.com/autos/foto1.webp',
    'https://r2.centronea.com/autos/foto2.webp',
    'https://r2.centronea.com/autos/foto3.webp',
  ];

  it('configures touch-pan-y CSS property to delegate horizontal swipe without browser delay', () => {
    const { container } = render(
      <CarCardSlider
        photos={samplePhotos}
        photo={samplePhotos[0]}
        marca="Toyota"
        modelo="Corolla"
        estado="Usado"
        activeIndex={0}
        totalPhotos={3}
        onOpenModal={vi.fn()}
        onPrev={vi.fn()}
        onNext={vi.fn()}
      />
    );

    const sliderRoot = container.firstChild;
    expect(sliderRoot.className).toContain('touch-pan-y');
    expect(sliderRoot.style.touchAction).toBe('pan-y');
  });

  it('coalesces drag frames and settles directly on the next photo', () => {
    const frames = [];
    vi.stubGlobal('requestAnimationFrame', vi.fn((callback) => {
      frames.push(callback);
      return frames.length;
    }));
    vi.stubGlobal('cancelAnimationFrame', vi.fn());
    try {
      const { container, unmount } = render(
        <CarCardSlider photos={samplePhotos} activeIndex={0} totalPhotos={3}
          marca="Toyota" modelo="Corolla" onNext={vi.fn()} onPrev={vi.fn()} />
      );
      const root = container.firstChild;
      const track = container.querySelector('.transform-gpu');
      fireEvent.touchStart(root, { touches: [{ clientX: 200, clientY: 100 }] });
      fireEvent.touchMove(root, { touches: [{ clientX: 170, clientY: 100 }] });
      fireEvent.touchMove(root, { touches: [{ clientX: 140, clientY: 100 }] });
      expect(frames).toHaveLength(1);
      frames[0]();
      expect(track.style.transform).toContain('-60px');
      fireEvent.touchEnd(root, { changedTouches: [{ clientX: 140, clientY: 100 }] });
      expect(track.style.transform).toBe('translate3d(-100%, 0, 0)');
      expect(track.style.willChange).toBe('transform');
      fireEvent.transitionEnd(track);
      expect(track.style.willChange).toBe('auto');
      unmount();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('triggers onNext with "swipe" method when dragged to the left past the threshold', () => {
    const onNextMock = vi.fn();
    const onPrevMock = vi.fn();
    const onOpenModalMock = vi.fn();

    const { container } = render(
      <CarCardSlider
        photos={samplePhotos}
        photo={samplePhotos[0]}
        marca="Toyota"
        modelo="Corolla"
        estado="Usado"
        activeIndex={0}
        totalPhotos={3}
        onOpenModal={onOpenModalMock}
        onPrev={onPrevMock}
        onNext={onNextMock}
      />
    );

    const sliderRoot = container.firstChild;

    // Simular arrastre táctil hacia la izquierda (deltaX = -60px)
    fireEvent.touchStart(sliderRoot, {
      touches: [{ clientX: 200, clientY: 100 }],
    });
    fireEvent.touchMove(sliderRoot, {
      touches: [{ clientX: 140, clientY: 100 }],
    });
    fireEvent.touchEnd(sliderRoot, {
      changedTouches: [{ clientX: 140, clientY: 100 }],
    });

    expect(onNextMock).toHaveBeenCalledTimes(1);
    expect(onNextMock.mock.calls[0][1]).toBe('swipe');
    expect(onPrevMock).not.toHaveBeenCalled();
    expect(onOpenModalMock).not.toHaveBeenCalled();
  });

  it('triggers onPrev with "swipe" method when dragged to the right past the threshold', () => {
    const onNextMock = vi.fn();
    const onPrevMock = vi.fn();
    const onOpenModalMock = vi.fn();

    const { container } = render(
      <CarCardSlider
        photos={samplePhotos}
        photo={samplePhotos[1]}
        marca="Toyota"
        modelo="Corolla"
        estado="Usado"
        activeIndex={1}
        totalPhotos={3}
        onOpenModal={onOpenModalMock}
        onPrev={onPrevMock}
        onNext={onNextMock}
      />
    );

    const sliderRoot = container.firstChild;

    // Simular arrastre táctil hacia la derecha (deltaX = +60px)
    fireEvent.touchStart(sliderRoot, {
      touches: [{ clientX: 100, clientY: 100 }],
    });
    fireEvent.touchMove(sliderRoot, {
      touches: [{ clientX: 160, clientY: 100 }],
    });
    fireEvent.touchEnd(sliderRoot, {
      changedTouches: [{ clientX: 160, clientY: 100 }],
    });

    expect(onPrevMock).toHaveBeenCalledTimes(1);
    expect(onPrevMock.mock.calls[0][1]).toBe('swipe');
    expect(onNextMock).not.toHaveBeenCalled();
    expect(onOpenModalMock).not.toHaveBeenCalled();
  });

  it('does NOT trigger navigation on micro-movements below threshold', () => {
    const onNextMock = vi.fn();
    const onPrevMock = vi.fn();

    const { container } = render(
      <CarCardSlider
        photos={samplePhotos}
        photo={samplePhotos[0]}
        marca="Toyota"
        modelo="Corolla"
        estado="Usado"
        activeIndex={0}
        totalPhotos={3}
        onOpenModal={vi.fn()}
        onPrev={onPrevMock}
        onNext={onNextMock}
      />
    );

    const sliderRoot = container.firstChild;

    // Movimiento menor a 15px
    fireEvent.touchStart(sliderRoot, {
      touches: [{ clientX: 100, clientY: 100 }],
    });
    fireEvent.touchMove(sliderRoot, {
      touches: [{ clientX: 108, clientY: 100 }],
    });
    fireEvent.touchEnd(sliderRoot, {
      changedTouches: [{ clientX: 108, clientY: 100 }],
    });

    expect(onPrevMock).not.toHaveBeenCalled();
    expect(onNextMock).not.toHaveBeenCalled();
  });

  it('does NOT intercept vertical scrolling gestures', () => {
    const onNextMock = vi.fn();
    const onPrevMock = vi.fn();

    const { container } = render(
      <CarCardSlider
        photos={samplePhotos}
        photo={samplePhotos[0]}
        marca="Toyota"
        modelo="Corolla"
        estado="Usado"
        activeIndex={0}
        totalPhotos={3}
        onOpenModal={vi.fn()}
        onPrev={onPrevMock}
        onNext={onNextMock}
      />
    );

    const sliderRoot = container.firstChild;

    // Desplazamiento claramente vertical (deltaY = 50px, deltaX = 4px)
    fireEvent.touchStart(sliderRoot, {
      touches: [{ clientX: 100, clientY: 100 }],
    });
    fireEvent.touchMove(sliderRoot, {
      touches: [{ clientX: 104, clientY: 150 }],
    });
    fireEvent.touchEnd(sliderRoot, {
      changedTouches: [{ clientX: 104, clientY: 150 }],
    });

    expect(onPrevMock).not.toHaveBeenCalled();
    expect(onNextMock).not.toHaveBeenCalled();
  });

  it('triggers onOpenModal when tapped without dragging', () => {
    const onOpenModalMock = vi.fn();

    render(
      <CarCardSlider
        photos={samplePhotos}
        photo={samplePhotos[0]}
        marca="Toyota"
        modelo="Corolla"
        estado="Usado"
        activeIndex={0}
        totalPhotos={3}
        onOpenModal={onOpenModalMock}
        onPrev={vi.fn()}
        onNext={vi.fn()}
      />
    );

    const button = screen.getByRole('button', { name: /abrir galería de toyota corolla/i });
    fireEvent.click(button);

    expect(onOpenModalMock).toHaveBeenCalledWith(0);
  });

  it('triggers onNext when dragged horizontally with mouse on desktop', () => {
    const onNextMock = vi.fn();
    const onPrevMock = vi.fn();
    const onOpenModalMock = vi.fn();

    const { container } = render(
      <CarCardSlider
        photos={samplePhotos}
        photo={samplePhotos[0]}
        marca="Toyota"
        modelo="Corolla"
        estado="Usado"
        activeIndex={0}
        totalPhotos={3}
        onOpenModal={onOpenModalMock}
        onPrev={onPrevMock}
        onNext={onNextMock}
      />
    );

    const sliderRoot = container.firstChild;

    // Simular arrastre con mouse hacia la izquierda (deltaX = -60px)
    fireEvent.mouseDown(sliderRoot, { button: 0, clientX: 200, clientY: 100 });
    fireEvent.mouseMove(sliderRoot, { clientX: 140, clientY: 100 });
    fireEvent.mouseUp(sliderRoot, { clientX: 140, clientY: 100 });

    expect(onNextMock).toHaveBeenCalledTimes(1);
    expect(onNextMock.mock.calls[0][1]).toBe('swipe');
    expect(onPrevMock).not.toHaveBeenCalled();
    expect(onOpenModalMock).not.toHaveBeenCalled();
  });

  it('prevents accidental modal opening when mouse drag ends on the card', () => {
    const onOpenModalMock = vi.fn();

    const { container } = render(
      <CarCardSlider
        photos={samplePhotos}
        photo={samplePhotos[0]}
        marca="Toyota"
        modelo="Corolla"
        estado="Usado"
        activeIndex={0}
        totalPhotos={3}
        onOpenModal={onOpenModalMock}
        onPrev={vi.fn()}
        onNext={vi.fn()}
      />
    );

    const sliderRoot = container.firstChild;
    const button = screen.getByRole('button', { name: /abrir galería de toyota corolla/i });

    // Drag gesture with mouse
    fireEvent.mouseDown(sliderRoot, { button: 0, clientX: 200, clientY: 100 });
    fireEvent.mouseMove(sliderRoot, { clientX: 140, clientY: 100 });
    fireEvent.mouseUp(sliderRoot, { clientX: 140, clientY: 100 });

    // Browser fires click on the button immediately after mouseUp
    fireEvent.click(button);

    expect(onOpenModalMock).not.toHaveBeenCalled();
  });

  it('does NOT trigger onPrefetch during vertical scrolling touches or simple tap', () => {
    const onPrefetchMock = vi.fn();

    const { container } = render(
      <CarCardSlider
        photos={samplePhotos}
        photo={samplePhotos[0]}
        marca="Toyota"
        modelo="Corolla"
        estado="Usado"
        activeIndex={0}
        totalPhotos={3}
        onOpenModal={vi.fn()}
        onPrev={vi.fn()}
        onNext={vi.fn()}
        onPrefetch={onPrefetchMock}
      />
    );

    const sliderRoot = container.firstChild;

    // 1. Simple touchstart (e.g. initiating a vertical scroll or preparing to tap)
    fireEvent.touchStart(sliderRoot, {
      touches: [{ clientX: 100, clientY: 100 }],
    });
    expect(onPrefetchMock).not.toHaveBeenCalled();

    // 2. Vertical scroll gesture (deltaY = 40px, deltaX = 3px)
    fireEvent.touchMove(sliderRoot, {
      touches: [{ clientX: 103, clientY: 140 }],
    });
    fireEvent.touchEnd(sliderRoot, {
      changedTouches: [{ clientX: 103, clientY: 140 }],
    });

    expect(onPrefetchMock).not.toHaveBeenCalled();
  });

  it('triggers onPrefetch when horizontal swipe is confirmed', () => {
    const onPrefetchMock = vi.fn();

    const { container } = render(
      <CarCardSlider
        photos={samplePhotos}
        photo={samplePhotos[0]}
        marca="Toyota"
        modelo="Corolla"
        estado="Usado"
        activeIndex={0}
        totalPhotos={3}
        onOpenModal={vi.fn()}
        onPrev={vi.fn()}
        onNext={vi.fn()}
        onPrefetch={onPrefetchMock}
      />
    );

    const sliderRoot = container.firstChild;

    fireEvent.touchStart(sliderRoot, {
      touches: [{ clientX: 100, clientY: 100 }],
    });
    expect(onPrefetchMock).not.toHaveBeenCalled();

    // Horizontal movement exceeding 14px threshold
    fireEvent.touchMove(sliderRoot, {
      touches: [{ clientX: 75, clientY: 102 }],
    });

    expect(onPrefetchMock).toHaveBeenCalledTimes(1);
  });
});

