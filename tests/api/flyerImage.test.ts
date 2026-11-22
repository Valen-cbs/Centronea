import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { fetchImageBuffer, MAX_FLYER_IMAGE_BYTES } from '../../api/_lib/flyerImage.js';

beforeEach(() => vi.stubEnv('R2_PUBLIC_URL', 'https://photos.example/media'));
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

it.each([
  'http://169.254.169.254/latest/meta-data/', 'http://127.0.0.1/admin',
  'http://[::1]/', 'https://photos.example.evil.test/media/a.jpg',
  'https://photos.example@evil.test/media/a.jpg', 'file:///etc/passwd',
  'https://photos.example/media/../../secret', 'https://photos.example/media-other/a.jpg',
  'https://photos.example/media///other.example/a.jpg',
  'https://user:password@photos.example/media/a.jpg',
  'https://photos.example/media/a.jpg?redirect=http://localhost',
])('rejects an untrusted URL before any network access: %s', async url => {
  const fetchMock = vi.fn();
  vi.stubGlobal('fetch', fetchMock);
  await expect(fetchImageBuffer(url)).rejects.toMatchObject({ status: 400 });
  expect(fetchMock).not.toHaveBeenCalled();
});

it('downloads only the configured R2 origin and refuses redirects', async () => {
  const fetchMock = vi.fn().mockResolvedValue(new Response(new Uint8Array([1, 2, 3]), {
    headers: { 'content-type': 'image/jpeg; charset=binary' },
  }));
  vi.stubGlobal('fetch', fetchMock);
  const result = await fetchImageBuffer('https://photos.example/media/a.jpg');
  expect(result).toEqual({ buffer: Buffer.from([1, 2, 3]), mimeType: 'image/jpeg' });
  expect(fetchMock).toHaveBeenCalledWith('https://photos.example/media/a.jpg', expect.objectContaining({ redirect: 'error' }));
});

it.each<HeadersInit>([
  { 'content-type': 'text/html' }, { 'content-type': 'image/svg+xml' },
  { 'content-type': 'image/png', 'content-length': String(MAX_FLYER_IMAGE_BYTES + 1) },
])('rejects invalid types and advertised oversized bodies: %j', async headers => {
  const response = new Response('bad', { headers });
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(response));
  await expect(fetchImageBuffer('https://photos.example/media/a.jpg')).rejects.toMatchObject({ status: 400 });
  expect(response.body?.locked).toBe(false);
});

it('bounds a chunked body even with no Content-Length and cancels it', async () => {
  const cancel = vi.fn();
  const body = new ReadableStream({
    start(controller) { controller.enqueue(new Uint8Array(MAX_FLYER_IMAGE_BYTES)); controller.enqueue(new Uint8Array(1)); },
    cancel,
  });
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(body, { headers: { 'content-type': 'image/png' } })));
  await expect(fetchImageBuffer('https://photos.example/media/a.png')).rejects.toMatchObject({ status: 413 });
  expect(cancel).toHaveBeenCalled();
});

it('fails closed without the configured bucket and on download errors', async () => {
  vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('network')));
  await expect(fetchImageBuffer('https://photos.example/media/a.jpg')).rejects.toThrow('network');
  vi.stubEnv('R2_PUBLIC_URL', '');
  await expect(fetchImageBuffer('https://photos.example/media/a.jpg')).rejects.toMatchObject({ status: 503 });
});
