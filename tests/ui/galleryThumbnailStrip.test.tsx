/** @vitest-environment happy-dom */
import { render, screen, within } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import GalleryThumbnailStrip from '../../src/components/GalleryThumbnailStrip.jsx';
import { prepareGalleryPreviews, retryGalleryPreview } from '../../src/services/galleryPreviews.js';

afterEach(() => vi.restoreAllMocks());

it('keeps thumbnails attached to their own strip when two views share the same URLs', async () => {
  vi.spyOn(HTMLImageElement.prototype, 'src', 'set').mockImplementation(function (this: HTMLImageElement, url: string) {
    this.setAttribute('src', url);
    Object.defineProperty(this, 'naturalWidth', { value: 640 });
    this.decode = async () => {};
    queueMicrotask(() => this.dispatchEvent(new Event('load')));
  });
  const props = { photos: ['/one.webp', '/two.webp'], currentIndex: 0, onNavigate: vi.fn(), reducedMotion: true };
  render(<section aria-label="Primera galería"><GalleryThumbnailStrip {...props} /></section>);
  const first = within(screen.getByRole('region', { name: 'Primera galería' }));
  const firstImages = await first.findAllByRole('img');

  const second = render(<section aria-label="Segunda galería"><GalleryThumbnailStrip {...props} /></section>);
  const secondImages = await within(screen.getByRole('region', { name: 'Segunda galería' })).findAllByRole('img');
  expect(secondImages[0]).not.toBe(firstImages[0]);
  expect(secondImages[0].getAttribute('src')).toBe(firstImages[0].getAttribute('src'));
  second.unmount();
  expect(first.getAllByRole('img')).toEqual(firstImages);
});

it('keeps the retry handlers when an aborted decode finishes late', async () => {
  const image = document.createElement('img');
  Object.defineProperty(image, 'complete', { value: false });
  Object.defineProperty(image, 'naturalWidth', { value: 640 });
  let finishDecode = () => {};
  const firstDecode = new Promise<void>(resolve => { finishDecode = resolve; });
  image.decode = vi.fn<() => Promise<void>>().mockReturnValueOnce(firstDecode).mockResolvedValue(undefined);
  const target = { image, url: '/one.webp' };
  const first = new AbortController();

  const preparation = prepareGalleryPreviews([target], first.signal);
  image.dispatchEvent(new Event('load'));
  first.abort();
  expect(await preparation).toEqual([false]);

  const retry = retryGalleryPreview(target, new AbortController().signal);
  const retryHandler = image.onload;
  finishDecode();
  await firstDecode;
  expect(image.onload).toBe(retryHandler);
  image.dispatchEvent(new Event('load'));
  expect(await retry).toBe(true);
});

it('reuses a prepared gallery immediately and prioritizes a newer gallery', async () => {
  const { readPreparedGalleryPreviews, warmGalleryPreviews } = await import('../../src/services/galleryPreviews.js');
  vi.spyOn(HTMLImageElement.prototype, 'src', 'set').mockImplementation(function (this: HTMLImageElement, url: string) {
    this.setAttribute('src', url);
    Object.defineProperty(this, 'naturalWidth', { configurable: true, value: 640 });
    Object.defineProperty(this, 'complete', { configurable: true, value: !url.includes('000000000001') && !url.includes('000000000002') });
    this.decode = async () => {};
    if (!url.includes('000000000001') && !url.includes('000000000002')) queueMicrotask(() => this.dispatchEvent(new Event('load')));
  });
  const blocked = [1, 2].map(index => `https://example.test/autos/uploads/foto-20000000-0000-4000-8000-${String(index).padStart(12, '0')}-full.webp`);
  const chosen = [3, 4].map(index => `https://example.test/autos/uploads/foto-20000000-0000-4000-8000-${String(index).padStart(12, '0')}-full.webp`);
  const first = warmGalleryPreviews(blocked);
  await warmGalleryPreviews(chosen);
  await first;
  expect(readPreparedGalleryPreviews(chosen)).toEqual([true, true]);
  const { container } = render(<GalleryThumbnailStrip photos={chosen} currentIndex={0} onNavigate={vi.fn()} reducedMotion />);
  expect(within(container).getAllByRole('img')).toHaveLength(2);
});

it('completa una descarga visible en una red lenta sin tener que reabrir el visor', async () => {
  vi.useFakeTimers();
  const image = document.createElement('img');
  Object.defineProperty(image, 'complete', { value: false });
  Object.defineProperty(image, 'naturalWidth', { value: 640 });
  image.decode = async () => {};
  const settled = vi.fn();
  try {
    const pending = prepareGalleryPreviews([{ image, url: '/slow.webp' }], new AbortController().signal, settled);
    await vi.advanceTimersByTimeAsync(10_000);
    expect(settled).not.toHaveBeenCalled();
    image.dispatchEvent(new Event('load'));
    expect(await pending).toEqual([true]);
    expect(settled).toHaveBeenCalledWith(0, true);
  } finally { vi.useRealTimers(); }
});
