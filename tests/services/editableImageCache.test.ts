/** @vitest-environment happy-dom */
import { beforeEach, afterEach, expect, it, vi } from 'vitest';
import { api } from '../../src/lib/apiClient.js';
import { loadEditableImage } from '../../src/lib/photoEditor.js';
import { readEditableImageSource, clearEditableImageCache } from '../../src/services/editableImageCache.js';

const session = (token: string) => sessionStorage.setItem('centronea_admin_session', JSON.stringify({ token }));
beforeEach(() => { sessionStorage.clear(); clearEditableImageCache(); session('first'); });
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

it('reopens a CORS-blocked image without rereading R2 through the private endpoint', async () => {
  vi.stubGlobal('Image', class {
    onerror?: () => void;
    onload?: () => void;
    set src(value: string) { queueMicrotask(() => (value.startsWith('https:') ? this.onerror : this.onload)?.()); }
  });
  const get = vi.spyOn(api, 'get').mockResolvedValue({ dataUrl: 'data:image/webp;base64,AAAA' });
  await loadEditableImage('https://photos.example/autos/one.webp');
  await loadEditableImage('https://photos.example/autos/one.webp');
  expect(get).toHaveBeenCalledExactlyOnceWith('/api/upload', { url: 'https://photos.example/autos/one.webp' });
});

it('shares in-flight reads and expires sources without keeping a failed read', async () => {
  let now = 1_000_000;
  vi.spyOn(Date, 'now').mockImplementation(() => now);
  const { promise, resolve } = Promise.withResolvers<string>();
  const load = vi.fn<() => Promise<string>>().mockReturnValueOnce(promise)
    .mockRejectedValueOnce(new Error('offline')).mockResolvedValue('new-source');
  const first = readEditableImageSource('one', load), second = readEditableImageSource('one', load);
  await vi.waitFor(() => expect(load).toHaveBeenCalledOnce());
  resolve('source');
  expect(await Promise.all([first, second])).toEqual(['source', 'source']);
  now += 300_001;
  await expect(readEditableImageSource('one', load)).rejects.toThrow('offline');
  expect(await readEditableImageSource('one', load)).toBe('new-source');
});

it('bounds the number of retained images and never reuses one from another session', async () => {
  const load = vi.fn().mockResolvedValue('image-bytes');
  for (const key of ['one', 'two', 'three', 'four']) await readEditableImageSource(key, load);
  await readEditableImageSource('four', load);
  expect(load).toHaveBeenCalledTimes(4);
  await readEditableImageSource('one', load);
  expect(load).toHaveBeenCalledTimes(5);
  session('second');
  await readEditableImageSource('one', load);
  expect(load).toHaveBeenCalledTimes(6);
});

it('discards an in-flight private source after logout', async () => {
  const { promise, resolve } = Promise.withResolvers<string>();
  const load = vi.fn(() => promise);
  const pending = readEditableImageSource('one', load);
  const rejected = expect(pending).rejects.toThrow('sesión administrativa cambió');
  await vi.waitFor(() => expect(load).toHaveBeenCalledOnce());
  sessionStorage.clear(); window.dispatchEvent(new Event('centronea_admin_auth'));
  resolve('private-bytes');
  await rejected;
});
