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

it('encodes full and thumbnail sizes from one decoded image in a single upload request', async () => {
  const canvases = [];
  vi.stubGlobal('document', { createElement: () => {
    const canvas = { width: 0, height: 0, getContext: () => ({ fillRect: vi.fn(), drawImage: vi.fn() }),
      toDataURL: () => `data:image/jpeg;base64,${canvas.width}x${canvas.height}` };
    canvases.push(canvas);
    return canvas;
  } });
  vi.stubGlobal('Image', class {
    naturalWidth = 2400;
    naturalHeight = 1800;
    set src(_value) { queueMicrotask(() => this.onload()); }
  });
  vi.stubGlobal('FileReader', class {
    readAsDataURL() { this.result = 'data:image/jpeg;base64,original'; queueMicrotask(() => this.onload()); }
  });
  api.post.mockResolvedValue({ url: 'https://photos.example/autos/new-full.jpg' });
  await expect(uploadCarImages([{}])).resolves.toEqual(['https://photos.example/autos/new-full.jpg']);
  expect(canvases.map(({ width, height }) => [width, height])).toEqual([[1600, 1200], [640, 480]]);
  expect(api.post).toHaveBeenCalledExactlyOnceWith('/api/upload', {
    dataUrl: 'data:image/jpeg;base64,1600x1200',
    thumbnailDataUrl: 'data:image/jpeg;base64,640x480', autoId: null,
  });
});

it('keeps the compressed original if thumbnail encoding is unavailable', async () => {
  let created = 0;
  vi.stubGlobal('document', { createElement: () => {
    created += 1;
    if (created === 2) throw new Error('thumbnail canvas unavailable');
    return { width: 0, height: 0, getContext: () => ({ fillRect: vi.fn(), drawImage: vi.fn() }),
      toDataURL: () => 'data:image/jpeg;base64,compressed' };
  } });
  vi.stubGlobal('Image', class {
    naturalWidth = 2400;
    naturalHeight = 1800;
    set src(_value) { queueMicrotask(() => this.onload()); }
  });
  vi.stubGlobal('FileReader', class {
    readAsDataURL() { this.result = 'data:image/jpeg;base64,original'; queueMicrotask(() => this.onload()); }
  });
  api.post.mockResolvedValue({ url: 'https://photos.example/autos/original.jpg' });
  await uploadCarImages([{}]);
  expect(api.post).toHaveBeenCalledExactlyOnceWith('/api/upload', {
    dataUrl: 'data:image/jpeg;base64,compressed', autoId: null,
  });
});
