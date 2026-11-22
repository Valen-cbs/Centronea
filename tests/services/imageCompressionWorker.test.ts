import type { CompressionReply, CompressionRequest } from '../../src/lib/imageCompressionProtocol.js';
import { requireTestValue } from '../helpers/requireTestValue.js';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

beforeEach(() => vi.resetModules());
afterEach(() => vi.unstubAllGlobals());

function setupWorker() {
  const instances: MockWorker[] = [];
  class MockWorker {
    postMessage = vi.fn<(message: CompressionRequest) => void>();
    terminate = vi.fn();
    onmessage?: (event: { data: CompressionReply }) => void;
    onerror?: () => void;

    constructor() { instances.push(this); }
  }
  vi.stubGlobal('OffscreenCanvas', class {});
  vi.stubGlobal('createImageBitmap', vi.fn());
  vi.stubGlobal('Worker', MockWorker);
  return instances;
}

it('keeps a browser without worker canvas on the compatible asynchronous path', async () => {
  vi.stubGlobal('Worker', undefined);
  const { compressImageInWorker } = await import('../../src/lib/imageCompressionWorker.js');
  expect(await compressImageInWorker(new Blob(['image']), 'image/webp')).toBeNull();
});

it('shares one worker and associates each result with its original photo', async () => {
  const instances = setupWorker();
  const { compressImageInWorker } = await import('../../src/lib/imageCompressionWorker.js');
  const first = compressImageInWorker(new Blob(['one']), 'image/webp');
  const second = compressImageInWorker(new Blob(['two']), 'image/webp');
  expect(instances).toHaveLength(1);
  const [one, two] = instances[0].postMessage.mock.calls.map(([message]) => message);
  const firstResult = { id: one.id, image: new Blob(['one']), thumbnail: new Blob(['one-small']) };
  const secondResult = { id: two.id, image: new Blob(['two']), thumbnail: new Blob(['two-small']) };
  requireTestValue(instances[0].onmessage, 'worker reply handler')({ data: secondResult });
  requireTestValue(instances[0].onmessage, 'worker reply handler')({ data: firstResult });
  expect(await first).toBe(firstResult);
  expect(await second).toBe(secondResult);
});

it('rejects only the photo whose compression failed', async () => {
  const file = new Blob(['photo']);
  const instances = setupWorker();
  const { compressImageInWorker } = await import('../../src/lib/imageCompressionWorker.js');
  const failing = compressImageInWorker(file, 'image/jpeg');
  const pending = compressImageInWorker(file, 'image/jpeg');
  const [first, second] = instances[0].postMessage.mock.calls.map(([message]) => message.id);
  requireTestValue(instances[0].onmessage, 'worker reply handler')({ data: { id: first, error: 'No se pudo procesar la imagen.' } });
  const successful = { id: second, image: file, thumbnail: file };
  requireTestValue(instances[0].onmessage, 'worker reply handler')({ data: successful });
  await expect(failing).rejects.toThrow('No se pudo procesar la imagen.');
  await expect(pending).resolves.toBe(successful);
  expect(instances[0].terminate).not.toHaveBeenCalled();
});

it('releases all pending photos and enables the fallback if the worker cannot start', async () => {
  const instances = setupWorker();
  const { compressImageInWorker } = await import('../../src/lib/imageCompressionWorker.js');
  const first = compressImageInWorker(new Blob(['one']), 'image/webp');
  const second = compressImageInWorker(new Blob(['two']), 'image/webp');
  requireTestValue(instances[0].onerror, 'worker error handler')();
  expect(await Promise.all([first, second])).toEqual([null, null]);
  expect(instances[0].terminate).toHaveBeenCalledOnce();
  expect(await compressImageInWorker(new Blob(['three']), 'image/webp')).toBeNull();
  expect(instances).toHaveLength(1);
});

it('processes large photos serially, bounds dimensions and closes decoded bitmaps', async () => {
  const postMessage = vi.fn();
  const workerScope: { postMessage: typeof postMessage; onmessage?: (event: MessageEvent<CompressionRequest>) => void } = { postMessage };
  vi.stubGlobal('self', workerScope);
  const canvases: [number, number][] = [];
  vi.stubGlobal('OffscreenCanvas', class {
    constructor(readonly width: number, readonly height: number) { canvases.push([width, height]); }
    getContext() { return { fillRect: vi.fn(), drawImage: vi.fn() }; }
    async convertToBlob({ type }: ImageEncodeOptions) { return new Blob(['compressed'], { type }); }
  });
  const close = vi.fn();
  const { promise, resolve: resolveFirst } = Promise.withResolvers<{ width: number; height: number; close: () => void }>();
  const decode = vi.fn().mockReturnValueOnce(promise)
    .mockResolvedValue({ width: 4032, height: 3024, close });
  vi.stubGlobal('createImageBitmap', decode);
  await import('../../src/workers/imageCompression.worker.ts');
  requireTestValue(workerScope.onmessage, 'worker request handler')(new MessageEvent('message', { data: { id: 1, file: new Blob(['one']), type: 'image/webp' } }));
  requireTestValue(workerScope.onmessage, 'worker request handler')(new MessageEvent('message', { data: { id: 2, file: new Blob(['two']), type: 'image/webp' } }));
  await vi.waitFor(() => expect(decode).toHaveBeenCalledOnce());
  resolveFirst({ width: 4032, height: 3024, close });
  await vi.waitFor(() => expect(postMessage).toHaveBeenCalledTimes(2));
  expect(canvases).toEqual([[1600, 1200], [640, 480], [1600, 1200], [640, 480]]);
  expect(close).toHaveBeenCalledTimes(2);
  expect(postMessage.mock.calls.map(([message]) => message.id)).toEqual([1, 2]);
});
