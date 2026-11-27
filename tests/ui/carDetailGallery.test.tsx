/**
 * @vitest-environment happy-dom
 */
import { assertTestValue, requireTestValue } from '../helpers/requireTestValue.js';
import type { ComponentProps } from 'react';
import type CarLightbox from '../../src/components/CarLightbox.jsx';
import type { CarGalleryHandle } from '../../src/components/CarDetailGallery.jsx';
import React, { createRef, act } from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import CarDetailGallery from '../../src/components/CarDetailGallery.jsx';

vi.mock('../../src/components/CarLightbox.jsx', () => ({
  default: function MockCarLightbox({ isOpen, autoTitle, currentIndex = 0, totalCount }: ComponentProps<typeof CarLightbox>) {
    if (!isOpen) return null;
    return (
      <div role="dialog" aria-label={`Galería de ${autoTitle}`}>
        <span>{`${currentIndex + 1} de ${totalCount}`}</span>
      </div>
    );
  },
}));

describe('CarDetailGallery Component', () => {
  it('acota la selección cuando se eliminan fotos y conserva la foto seleccionada al reordenar', () => {
    const photos = ['one', 'two', 'three', 'four', 'five'];
    const { rerender } = render(<CarDetailGallery carId="same-car" photos={photos} totalPhotos={5} />);
    fireEvent.click(screen.getByRole('button', { name: 'Ver foto 5 de 5' }));
    expect(screen.getByText('5/5')).toBeDefined();
    rerender(<CarDetailGallery carId="same-car" photos={['one', 'two']} totalPhotos={2} />);
    expect(screen.getByText('2/2')).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'Ver foto 2 de 2' }));
    rerender(<CarDetailGallery carId="same-car" photos={['two', 'one']} totalPhotos={2} />);
    expect(screen.getByText('1/2')).toBeDefined();
  });

  const samplePhotos = [
    'https://r2.centronea.com/autos/foto1.webp',
    'https://r2.centronea.com/autos/foto2.webp',
    'https://r2.centronea.com/autos/foto3.webp',
  ];

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders active photo and photo counter badge', () => {
    render(
      <CarDetailGallery
        photos={samplePhotos}
        marca="Toyota"
        modelo="Corolla"
        totalPhotos={3}
      />
    );

    const mainImg = screen.getByAltText('Toyota Corolla');
    expect(mainImg.getAttribute('src')).toBe(samplePhotos[0]);
    expect(screen.getByText('1/3')).toBeDefined();
  });

  it('navigates next and previous using arrow buttons', () => {
    const onIndexChange = vi.fn();
    render(
      <CarDetailGallery
        photos={samplePhotos}
        marca="Toyota"
        modelo="Corolla"
        totalPhotos={3}
        onIndexChange={onIndexChange}
      />
    );

    const nextBtn = screen.getByRole('button', { name: /foto siguiente/i });
    fireEvent.click(nextBtn);

    expect(screen.getByText('2/3')).toBeDefined();
    expect(onIndexChange).toHaveBeenCalledWith(1);

    const prevBtn = screen.getByRole('button', { name: /foto anterior/i });
    fireEvent.click(prevBtn);

    expect(screen.getByText('1/3')).toBeDefined();
    expect(onIndexChange).toHaveBeenCalledWith(0);
  });

  it('navigates when clicking thumbnail in thumbnail strip', () => {
    const onIndexChange = vi.fn();
    render(
      <CarDetailGallery
        photos={samplePhotos}
        marca="Toyota"
        modelo="Corolla"
        totalPhotos={3}
        onIndexChange={onIndexChange}
      />
    );

    const thumbBtn = screen.getByRole('button', { name: /ver foto 3 de 3/i });
    fireEvent.click(thumbBtn);

    expect(screen.getByText('3/3')).toBeDefined();
    expect(onIndexChange).toHaveBeenCalledWith(2);
  });

  it('opens lightbox on main image click and loads lazy CarLightbox', async () => {
    render(
      <CarDetailGallery
        photos={samplePhotos}
        marca="Toyota"
        modelo="Corolla"
        totalPhotos={3}
      />
    );

    // Initial state: lightbox dialog is not present
    expect(screen.queryByRole('dialog')).toBeNull();

    // Click main image
    const mainImg = screen.getByAltText('Toyota Corolla');
    fireEvent.click(requireTestValue(mainImg.closest('div'), "mainImg.closest('div')"));

    // Lightbox should mount asynchronously via Suspense
    await waitFor(() => {
      expect(screen.getByRole('dialog')).toBeDefined();
    });

    expect(await screen.findByText('1 de 3')).toBeDefined();
  });

  it('opens lightbox via imperative handle ref', async () => {
    const galleryRef = createRef<CarGalleryHandle>();
    render(
      <CarDetailGallery
        ref={galleryRef}
        photos={samplePhotos}
        marca="Toyota"
        modelo="Corolla"
        totalPhotos={3}
      />
    );

    expect(screen.queryByRole('dialog')).toBeNull();

    act(() => {
      requireTestValue(galleryRef.current, 'gallery handle').openLightbox();
    });

    await waitFor(() => {
      expect(screen.getByRole('dialog')).toBeDefined();
    });

    expect(await screen.findByText('1 de 3')).toBeDefined();
  });

  it('handles horizontal swipe gestures on main image', () => {
    const onIndexChange = vi.fn();
    const { container } = render(
      <CarDetailGallery
        photos={samplePhotos}
        marca="Toyota"
        modelo="Corolla"
        totalPhotos={3}
        onIndexChange={onIndexChange}
      />
    );

    const swipeContainer = container.querySelector('.touch-pan-y');
    assertTestValue(swipeContainer, "swipeContainer");
    expect(swipeContainer).not.toBeNull();

    // Swipe left (next photo)
    fireEvent.pointerDown(swipeContainer, { pointerId: 1, isPrimary: true, pointerType: 'touch', button: 0, clientX: 200, clientY: 100 });
    fireEvent.pointerMove(swipeContainer, { pointerId: 1, isPrimary: true, pointerType: 'touch', button: 0, clientX: 130, clientY: 100 });
    fireEvent.pointerUp(swipeContainer, { pointerId: 1, isPrimary: true, pointerType: 'touch', button: 0, clientX: 130, clientY: 100 });

    expect(screen.getByText('2/3')).toBeDefined();
    expect(onIndexChange).toHaveBeenCalledWith(1);

    // Swipe right (prev photo)
    fireEvent.pointerDown(swipeContainer, { pointerId: 1, isPrimary: true, pointerType: 'touch', button: 0, clientX: 100, clientY: 100 });
    fireEvent.pointerMove(swipeContainer, { pointerId: 1, isPrimary: true, pointerType: 'touch', button: 0, clientX: 170, clientY: 100 });
    fireEvent.pointerUp(swipeContainer, { pointerId: 1, isPrimary: true, pointerType: 'touch', button: 0, clientX: 170, clientY: 100 });

    expect(screen.getByText('1/3')).toBeDefined();
    expect(onIndexChange).toHaveBeenCalledWith(0);
  });

  it('handles desktop mouse drag to slide photos horizontally without opening lightbox', () => {
    const onIndexChange = vi.fn();
    const { container } = render(
      <CarDetailGallery
        photos={samplePhotos}
        marca="Toyota"
        modelo="Corolla"
        totalPhotos={3}
        onIndexChange={onIndexChange}
      />
    );

    const swipeContainer = container.querySelector('.touch-pan-y');
    assertTestValue(swipeContainer, "swipeContainer");
    expect(swipeContainer).not.toBeNull();

    // Mouse drag left (next photo: deltaX = -70px)
    fireEvent.pointerDown(swipeContainer, { pointerId: 1, isPrimary: true, pointerType: 'mouse', button: 0, clientX: 200, clientY: 100 });
    fireEvent.pointerMove(swipeContainer, { pointerId: 1, isPrimary: true, pointerType: 'mouse', clientX: 130, clientY: 100 });
    fireEvent.pointerUp(swipeContainer, { pointerId: 1, isPrimary: true, pointerType: 'mouse', clientX: 130, clientY: 100 });

    expect(screen.getByText('2/3')).toBeDefined();
    expect(onIndexChange).toHaveBeenCalledWith(1);

    // After drag, clicking the container should not open the lightbox
    fireEvent.click(swipeContainer);
    expect(screen.queryByRole('dialog')).toBeNull();

    // Mouse drag right (prev photo: deltaX = +70px)
    fireEvent.pointerDown(swipeContainer, { pointerId: 1, isPrimary: true, pointerType: 'mouse', button: 0, clientX: 100, clientY: 100 });
    fireEvent.pointerMove(swipeContainer, { pointerId: 1, isPrimary: true, pointerType: 'mouse', clientX: 170, clientY: 100 });
    fireEvent.pointerUp(swipeContainer, { pointerId: 1, isPrimary: true, pointerType: 'mouse', clientX: 170, clientY: 100 });

    expect(screen.getByText('1/3')).toBeDefined();
    expect(onIndexChange).toHaveBeenCalledWith(0);
  });
  it('does not change photo after a predominantly vertical touch gesture', () => {
    const onIndexChange = vi.fn();
    const { container } = render(<CarDetailGallery photos={samplePhotos} onIndexChange={onIndexChange} />);
    const stage = container.querySelector('.touch-pan-y');
    assertTestValue(stage, "stage");
    fireEvent.pointerDown(stage, { pointerId: 1, isPrimary: true, pointerType: 'touch', button: 0, clientX: 200, clientY: 100 });
    fireEvent.pointerMove(stage, { pointerId: 1, isPrimary: true, pointerType: 'touch', button: 0, clientX: 140, clientY: 240 });
    fireEvent.pointerUp(stage, { pointerId: 1, isPrimary: true, pointerType: 'touch', button: 0, clientX: 140, clientY: 240 });
    expect(onIndexChange).not.toHaveBeenCalled();
  });

});
