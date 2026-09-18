import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { readTextStream } from '../../src/services/textStream.js';
import { LiveAudioCapture } from '../../src/services/audio/liveAudioCapture.js';
const { api } = vi.hoisted(() => ({ api: { post: vi.fn(), delete: vi.fn(), put: vi.fn() } }));
vi.mock('../../src/lib/apiClient.js', () => ({ api }));
import { uploadCarImages } from '../../src/lib/storage.js';

afterEach(() => vi.unstubAllGlobals());
beforeEach(() => { api.post.mockReset(); api.delete.mockReset().mockResolvedValue({ ok: true }); });
it('decodes multibyte UTF-8 across packet boundaries', async () => {
  const bytes = new TextEncoder().encode('Hola, vehículo 🚗');
  const body = new ReadableStream({ start(controller) {
    for (const byte of bytes) controller.enqueue(Uint8Array.of(byte));
    controller.close();
  } });
  let text = '';
  for await (const chunk of readTextStream({ body })) text += chunk;
  expect(text).toBe('Hola, vehículo 🚗');
  expect(body.locked).toBe(false);
});
it('cancels a pending read when the caller aborts', async () => {
  const cancel = vi.fn();
  const body = new ReadableStream({ cancel });
  const controller = new AbortController();
  const iterator = readTextStream({ body }, controller.signal);
  const pending = iterator.next();
  controller.abort();
  await expect(pending).rejects.toMatchObject({ name: 'AbortError' });
  expect(cancel).toHaveBeenCalledOnce();
  expect(body.locked).toBe(false);
});
it('releases microphone permission granted after the session closed', async () => {
  let grant;
  const getUserMedia = vi.fn(() => new Promise(resolve => { grant = resolve; }));
  const capture = new LiveAudioCapture({ getUserMedia, recorder: { cancel: vi.fn() }, detector: { stop: vi.fn() } });
  const pending = capture.acquire();
  capture.dispose();
  const track = { stop: vi.fn(), readyState: 'live' };
  grant({ getTracks: () => [track] });
  expect(await pending).toBeNull();
  expect(track.stop).toHaveBeenCalledOnce();
  expect(capture.stream).toBeNull();
});
it('reuses live tracks and reacquires ended tracks', async () => {
  const old = { stop: vi.fn(), readyState: 'live', enabled: true };
  const fresh = { stop: vi.fn(), readyState: 'live', enabled: true };
  const stream = track => ({ getTracks: () => [track], getAudioTracks: () => [track] });
  const capture = new LiveAudioCapture({ getUserMedia: vi.fn().mockResolvedValueOnce(stream(old)).mockResolvedValueOnce(stream(fresh)),
    recorder: { cancel: vi.fn() }, detector: { stop: vi.fn() } });
  await capture.acquire(); capture.pause(); expect(old.enabled).toBe(false);
  await capture.acquire(); expect(old.enabled).toBe(true);
  old.readyState = 'ended'; await capture.acquire();
  expect(capture.stream.getTracks()).toEqual([fresh]);
  capture.dispose(); expect(fresh.stop).toHaveBeenCalledOnce();
});
it('cleans every successful upload when another file in the batch fails', async () => {
  vi.stubGlobal('FileReader', class { readAsDataURL() { this.result = 'data:image/webp;base64,UklGRg=='; queueMicrotask(() => this.onload()); } });
  api.post.mockResolvedValueOnce({ url: 'https://photos.example/autos/1.webp' })
    .mockRejectedValueOnce(new Error('upload failed')).mockResolvedValueOnce({ url: 'https://photos.example/autos/3.webp' });
  await expect(uploadCarImages([{}, {}, {}])).rejects.toThrow('upload failed');
  expect(api.delete).toHaveBeenCalledWith('/api/upload', { urls: ['https://photos.example/autos/1.webp', 'https://photos.example/autos/3.webp'] });
});
