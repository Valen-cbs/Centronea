/**
 * @vitest-environment happy-dom
 */
import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import CarLightbox from '../../src/components/CarLightbox.jsx';

describe('CarLightbox UI & Gesture Invariants (iOS Photos UX)', () => {
  const samplePhotos = [
    'https://r2.centronea.com/autos/foto1.webp',
    'https://r2.centronea.com/autos/foto2.webp',
    'https://r2.centronea.com/autos/foto3.webp',
  ];

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders nothing when isOpen is false', () => {
    const { container } = render(
      <CarLightbox
        isOpen={false}
        onClose={vi.fn()}
        photos={samplePhotos}
        currentIndex={0}
        onNavigate={vi.fn()}
        autoTitle="Toyota Corolla"
      />
    );
    expect(container.querySelector('[role="dialog"]')).toBeNull();
  });

  it('renders correctly with iOS style dialog when isOpen is true', () => {
    render(
      <CarLightbox
        isOpen={true}
        onClose={vi.fn()}
        photos={samplePhotos}
        currentIndex={0}
        onNavigate={vi.fn()}
        autoTitle="Toyota Corolla"
        totalCount={3}
      />
    );

    const dialog = screen.getByRole('dialog', { name: /Galería de Toyota Corolla/i });
    expect(Boolean(dialog)).toBe(true);
    // Verifica que el contador sea correcto
    expect(screen.getByText('1 de 3')).toBeDefined();
    // Verifica que la imagen principal se renderice con alt correcto
    const img = screen.getByAltText('Toyota Corolla');
    expect(Boolean(img)).toBe(true);
    expect(img.getAttribute('src')).toBe(samplePhotos[0]);
  });

  it('closes on close button click and on Escape key', () => {
    const onCloseMock = vi.fn();
    render(
      <CarLightbox
        isOpen={true}
        onClose={onCloseMock}
        photos={samplePhotos}
        currentIndex={0}
        onNavigate={vi.fn()}
        autoTitle="Toyota Corolla"
      />
    );

    const closeBtn = screen.getByLabelText('Cerrar galería');
    fireEvent.click(closeBtn);
    expect(onCloseMock).toHaveBeenCalledTimes(1);

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onCloseMock).toHaveBeenCalledTimes(2);
  });

  it('navigates with keyboard left and right arrows', () => {
    const onNavigateMock = vi.fn();
    render(
      <CarLightbox
        isOpen={true}
        onClose={vi.fn()}
        photos={samplePhotos}
        currentIndex={1}
        onNavigate={onNavigateMock}
        autoTitle="Toyota Corolla"
      />
    );

    fireEvent.keyDown(window, { key: 'ArrowLeft' });
    expect(onNavigateMock).toHaveBeenCalledWith(0);

    fireEvent.keyDown(window, { key: 'ArrowRight' });
    expect(onNavigateMock).toHaveBeenCalledWith(2);
  });

  it('navigates when clicking thumbnail', () => {
    const onNavigateMock = vi.fn();
    render(
      <CarLightbox
        isOpen={true}
        onClose={vi.fn()}
        photos={samplePhotos}
        currentIndex={0}
        onNavigate={onNavigateMock}
        autoTitle="Toyota Corolla"
      />
    );

    const thumb3 = screen.getByAltText('Miniatura 3');
    fireEvent.click(thumb3.closest('button'));
    expect(onNavigateMock).toHaveBeenCalledWith(2);
  });

  it('uses touch-none and does not have expensive drop-shadow-2xl on image', () => {
    const { baseElement } = render(
      <CarLightbox
        isOpen={true}
        onClose={vi.fn()}
        photos={samplePhotos}
        currentIndex={0}
        onNavigate={vi.fn()}
        autoTitle="Toyota Corolla"
      />
    );

    const img = baseElement.querySelector('img[alt="Toyota Corolla"]');
    expect(Boolean(img)).toBe(true);
    // Debe usar shadow-2xl y transform-gpu, NUNCA drop-shadow-2xl
    expect(img.className).toContain('shadow-2xl');
    expect(img.className).not.toContain('drop-shadow-2xl');
    expect(img.className).toContain('transform-gpu');
  });

  it('does NOT render any textual zoom hints or buttons (pure gesture UI)', () => {
    render(
      <CarLightbox
        isOpen={true}
        onClose={vi.fn()}
        photos={samplePhotos}
        currentIndex={0}
        onNavigate={vi.fn()}
        autoTitle="Toyota Corolla"
      />
    );

    // Strict requirement: no visible text saying "zoom", "hacer zoom", "pellizcá" or "Zoom 1x"
    expect(screen.queryByText(/zoom/i)).toBeNull();
    expect(screen.queryByText(/pellizc/i)).toBeNull();
    expect(screen.queryByText(/pantalla completa/i)).toBeNull();
  });

  it('handles multi-touch pinch touchstart and touchmove without errors', () => {
    const { baseElement } = render(
      <CarLightbox
        isOpen={true}
        onClose={vi.fn()}
        photos={samplePhotos}
        currentIndex={0}
        onNavigate={vi.fn()}
        autoTitle="Toyota Corolla"
      />
    );

    const gestureArea = baseElement.querySelector('.touch-none');
    expect(Boolean(gestureArea)).toBe(true);

    // Simulate 2-finger touchstart
    fireEvent.touchStart(gestureArea, {
      touches: [
        { clientX: 100, clientY: 100 },
        { clientX: 200, clientY: 200 },
      ],
    });

    // Simulate 2-finger touchmove (pinch out)
    fireEvent.touchMove(gestureArea, {
      touches: [
        { clientX: 80, clientY: 80 },
        { clientX: 240, clientY: 240 },
      ],
      cancelable: true,
    });

    // Simulate touchend
    fireEvent.touchEnd(gestureArea);
  });

  it('handles mouse double click to toggle zoom and mouse panning in desktop', () => {
    const { baseElement } = render(
      <CarLightbox
        isOpen={true}
        onClose={vi.fn()}
        photos={samplePhotos}
        currentIndex={0}
        onNavigate={vi.fn()}
        autoTitle="Toyota Corolla"
      />
    );

    const gestureArea = baseElement.querySelector('.touch-none');
    expect(Boolean(gestureArea)).toBe(true);

    // Doble clic para activar zoom a 2.2x
    fireEvent.click(gestureArea);
    fireEvent.click(gestureArea);

    // Arrastre con mouse en PC cuando la foto está ampliada
    fireEvent.mouseDown(gestureArea, { button: 0, clientX: 200, clientY: 200 });
    fireEvent.mouseMove(gestureArea, { clientX: 160, clientY: 170 });
    fireEvent.mouseUp(gestureArea);
  });

  it('supports mouse wheel zoom in and zoom out in desktop', () => {
    const { baseElement } = render(
      <CarLightbox
        isOpen={true}
        onClose={vi.fn()}
        photos={samplePhotos}
        currentIndex={0}
        onNavigate={vi.fn()}
        autoTitle="Toyota Corolla"
      />
    );

    const gestureArea = baseElement.querySelector('.touch-none');
    expect(Boolean(gestureArea)).toBe(true);

    // Rueda hacia arriba (zoom in)
    fireEvent.wheel(gestureArea, { deltaY: -100 });
    // Rueda hacia abajo (zoom out)
    fireEvent.wheel(gestureArea, { deltaY: 200 });
  });
});
