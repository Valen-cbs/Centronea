/**
 * @vitest-environment happy-dom
 */
import { assertTestValue, requireTestValue } from '../helpers/requireTestValue.js';
import React, { useState } from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import CarLightbox from '../../src/components/CarLightbox.jsx';

vi.mock('../../src/services/galleryPreviews.js', () => ({
  readPreparedGalleryPreviews: () => [],
  prepareGalleryPreviews: async (targets: { image: HTMLImageElement; url: string }[], _signal: AbortSignal, onSettled: (index: number, ready: boolean) => void) => targets.map(({ image, url }, index) => {
    image.src = url;
    onSettled(index, true);
    return true;
  }),
}));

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

  it('shows the original in the viewer and thumbnails only in the strip', async () => {
    const original = 'https://photos.example/autos/uploads/foto-11111111-2222-4333-8444-555555555555-full.webp';
    render(<CarLightbox isOpen onClose={vi.fn()} photos={[original, samplePhotos[1]]}
      currentIndex={0} onNavigate={vi.fn()} autoTitle="Toyota Corolla" />);
    expect(screen.getByAltText('Toyota Corolla').getAttribute('src')).toBe(original);
    await waitFor(() => expect(document.querySelector(`img[src="${original.replace('-full.', '-thumb.')}"]`)).not.toBeNull());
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

  it('navigates when clicking thumbnail', async () => {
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

    const thumb3 = await screen.findByAltText('Miniatura 3');
    fireEvent.click(requireTestValue(thumb3.closest('button'), "thumb3.closest('button')"));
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
    assertTestValue(img, "img");
    expect(Boolean(img)).toBe(true);
    expect(img.className).not.toContain('drop-shadow-2xl');
    expect(baseElement.querySelector('[data-gallery-stage]')?.classList.contains('touch-none')).toBe(true);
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
    expect(screen.queryByRole('button', { name: 'Recortar imagen' })).toBeNull();
  });

  it('offers the crop action only when provided and sends the currently displayed photo index', () => {
    const edit = vi.fn();
    render(<CarLightbox isOpen onClose={vi.fn()} photos={samplePhotos}
      currentIndex={2} onNavigate={vi.fn()} autoTitle="Fotos del vehículo" onEdit={edit} />);
    const crop = screen.getByRole('button', { name: 'Recortar imagen' });
    const close = screen.getByRole('button', { name: 'Cerrar galería' });
    expect(crop.parentElement).toBe(close.parentElement);
    fireEvent.click(crop);
    expect(edit).toHaveBeenCalledExactlyOnceWith(2);
  });

  function InteractiveViewer() {
    const [index, setIndex] = useState(0);
    return <CarLightbox isOpen onClose={vi.fn()} photos={samplePhotos}
      currentIndex={index} onNavigate={setIndex} autoTitle="Toyota Corolla" />;
  }

  it.each(['mouse', 'touch'])('changes exactly one photo after a %s swipe and can swipe back', async (pointerType) => {
    const { baseElement } = render(<InteractiveViewer />);
    const stage = baseElement.querySelector('[data-gallery-stage]');
    assertTestValue(stage, "stage");
    Object.defineProperty(stage, 'clientWidth', { value: 400 });
    const swipe = (from: number, to: number) => {
      fireEvent.pointerDown(stage, { pointerId: 1, pointerType, button: 0, clientX: from, clientY: 150 });
      fireEvent.pointerMove(stage, { pointerId: 1, pointerType, clientX: to, clientY: 150 });
      fireEvent.pointerUp(stage, { pointerId: 1, pointerType, clientX: to, clientY: 150 });
    };
    swipe(300, 100);
    await waitFor(() => expect(screen.getByText('2 de 3')).toBeDefined());
    swipe(100, 300);
    await waitFor(() => expect(screen.getByText('1 de 3')).toBeDefined());
  });

  it('accepts a second flick while the first photo is still sliding into place', async () => {
    const { baseElement } = render(<InteractiveViewer />);
    const stage = baseElement.querySelector('[data-gallery-stage]');
    assertTestValue(stage, 'stage');
    Object.defineProperty(stage, 'clientWidth', { value: 390 });
    for (const pointerId of [1, 2]) {
      fireEvent.pointerDown(stage, { pointerId, pointerType: 'touch', clientX: 310, clientY: 175 });
      fireEvent.pointerMove(stage, { pointerId, pointerType: 'touch', clientX: 95, clientY: 175 });
      fireEvent.pointerUp(stage, { pointerId, pointerType: 'touch', clientX: 95, clientY: 175 });
    }
    await waitFor(() => expect(screen.getByText('3 de 3')).toBeDefined());
  });

  it('cancels a touch swipe without navigating and keeps pinch separate from navigation', async () => {
    const { baseElement } = render(<InteractiveViewer />);
    const stage = baseElement.querySelector('[data-gallery-stage]');
    assertTestValue(stage, "stage");
    Object.defineProperty(stage, 'clientWidth', { value: 400 });
    fireEvent.pointerDown(stage, { pointerId: 1, pointerType: 'touch', clientX: 300, clientY: 150 });
    fireEvent.pointerMove(stage, { pointerId: 1, pointerType: 'touch', clientX: 100, clientY: 150 });
    fireEvent.pointerCancel(stage, { pointerId: 1, pointerType: 'touch', clientX: 100, clientY: 150 });
    expect(screen.getByText('1 de 3')).toBeDefined();
    fireEvent.pointerDown(stage, { pointerId: 1, pointerType: 'touch', clientX: 100, clientY: 150 });
    fireEvent.pointerDown(stage, { pointerId: 2, pointerType: 'touch', clientX: 200, clientY: 150 });
    fireEvent.pointerMove(stage, { pointerId: 2, pointerType: 'touch', clientX: 320, clientY: 150 });
    fireEvent.pointerUp(stage, { pointerId: 2, pointerType: 'touch', clientX: 320, clientY: 150 });
    fireEvent.pointerUp(stage, { pointerId: 1, pointerType: 'touch', clientX: 100, clientY: 150 });
    expect(screen.getByText('1 de 3')).toBeDefined();
    fireEvent.wheel(stage, { deltaY: 1000 });
    fireEvent.click(screen.getByLabelText('Imagen siguiente'));
    await waitFor(() => expect(screen.getByText('2 de 3')).toBeDefined());
  });
});
