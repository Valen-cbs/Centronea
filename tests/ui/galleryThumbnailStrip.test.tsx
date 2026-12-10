/** @vitest-environment happy-dom */
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import GalleryThumbnailStrip from '../../src/components/GalleryThumbnailStrip.jsx';

afterEach(() => vi.unstubAllGlobals());

it('loads photos near the strip and retains the first image when the list expands', () => {
  let intersect: (target: Element) => void = () => {};
  vi.stubGlobal('IntersectionObserver', class {
    constructor(callback: IntersectionObserverCallback) {
      intersect = target => callback([{ target, isIntersecting: true } as IntersectionObserverEntry], this as unknown as IntersectionObserver);
    }
    observe() {}
    unobserve() {}
    disconnect() {}
  });
  const photos = ['/one.webp', '/two.webp', '/three.webp'];
  const props = { currentIndex: 0, onNavigate: vi.fn(), reducedMotion: true };
  const { rerender } = render(<GalleryThumbnailStrip {...props} photos={photos.slice(0, 2)} />);
  const first = screen.getByAltText('Miniatura 1');
  fireEvent.load(first);
  expect(screen.getByRole('img', { name: 'Miniatura 1' })).toBe(first);
  expect(screen.queryByAltText('Miniatura 2')).toBeNull();

  rerender(<GalleryThumbnailStrip {...props} photos={photos} />);
  expect(screen.getByRole('img', { name: 'Miniatura 1' })).toBe(first);
  act(() => intersect(screen.getByRole('button', { name: 'Miniatura 2' })));
  expect(screen.getByAltText('Miniatura 2').getAttribute('src')).toBe(photos[1]);
  expect(screen.queryByAltText('Miniatura 3')).toBeNull();
});

it('keeps loading state local to each strip and retries a failed image on navigation', () => {
  const onNavigate = vi.fn();
  const props = { photos: ['/one.webp', '/two.webp'], currentIndex: 0, onNavigate, reducedMotion: true };
  render(<>
    <section aria-label="Primera galería"><GalleryThumbnailStrip {...props} /></section>
    <section aria-label="Segunda galería"><GalleryThumbnailStrip {...props} /></section>
  </>);
  const first = within(screen.getByRole('region', { name: 'Primera galería' }));
  const second = within(screen.getByRole('region', { name: 'Segunda galería' }));
  fireEvent.error(first.getByAltText('Miniatura 1'));
  fireEvent.load(second.getByAltText('Miniatura 1'));
  expect(second.getByRole('img', { name: 'Miniatura 1' })).toBeDefined();

  const failed = first.getByAltText('Miniatura 1');
  fireEvent.click(first.getByRole('button', { name: 'Reintentar miniatura 1' }));
  expect(onNavigate).toHaveBeenCalledWith(0);
  expect(first.getByAltText('Miniatura 1')).not.toBe(failed);
  fireEvent.load(first.getByAltText('Miniatura 1'));
  expect(first.getByRole('img', { name: 'Miniatura 1' })).toBeDefined();
});
