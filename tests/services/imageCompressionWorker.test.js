import { afterEach, beforeEach, expect, it, vi } from 'vitest';

beforeEach(() => vi.resetModules());
afterEach(() => vi.unstubAllGlobals());

function setupWorker() {
  const instances = [];
  vi.stubGlobal('OffscreenCanvas', class {});
  vi.stubGlobal('createImageBitmap', vi.fn());
  vi.stubGlobal('Worker', class {
    postMessage = vi.fn();
    terminate = vi.fn();
    constructor() { instances.push(this); }
  });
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
  instances[0].onmessage({ data: secondResult });
  instances[0].onmessage({ data: firstResult });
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
  instances[0].onmessage({ data: { id: first, error: 'No se pudo procesar la imagen.' } });
  const successful = { id: second, image: file, thumbnail: file };
  instances[0].onmessage({ data: successful });
  await expect(failing).rejects.toThrow('No se pudo procesar la imagen.');
  await expect(pending).resolves.toBe(successful);
  expect(instances[0].terminate).not.toHaveBeenCalled();
});

it('releases all pending photos and enables the fallback if the worker cannot start', async () => {
  const instances = setupWorker();
  const { compressImageInWorker } = await import('../../src/lib/imageCompressionWorker.js');
  const first = compressImageInWorker(new Blob(['one']), 'image/webp');
  const second = compressImageInWorker(new Blob(['two']), 'image/webp');
  instances[0].onerror();
  expect(await Promise.all([first, second])).toEqual([null, null]);
  expect(instances[0].terminate).toHaveBeenCalledOnce();
  expect(await compressImageInWorker(new Blob(['three']), 'image/webp')).toBeNull();
  expect(instances).toHaveLength(1);
});

it('processes large photos serially, bounds dimensions and closes decoded bitmaps', async () => {
  const postMessage = vi.fn();
  vi.stubGlobal('self', { postMessage });
  const canvases = [];
  vi.stubGlobal('OffscreenCanvas', class {
    constructor(width, height) { this.width = width; this.height = height; canvases.push([width, height]); }
    getContext() { return { fillRect: vi.fn(), drawImage: vi.fn() }; }
    async convertToBlob({ type }) { return new Blob(['compressed'], { type }); }
  });
  const close = vi.fn();
  let resolveFirst;
  const decode = vi.fn().mockImplementationOnce(() => new Promise(resolve => { resolveFirst = resolve; }))
    .mockResolvedValue({ width: 4032, height: 3024, close });
  vi.stubGlobal('createImageBitmap', decode);
  await import('../../src/workers/imageCompression.worker.ts');
  self.onmessage({ data: { id: 1, file: new Blob(['one']), type: 'image/webp' } });
  self.onmessage({ data: { id: 2, file: new Blob(['two']), type: 'image/webp' } });
  await vi.waitFor(() => expect(decode).toHaveBeenCalledOnce());
  resolveFirst({ width: 4032, height: 3024, close });
  await vi.waitFor(() => expect(postMessage).toHaveBeenCalledTimes(2));
  expect(canvases).toEqual([[1600, 1200], [640, 480], [1600, 1200], [640, 480]]);
  expect(close).toHaveBeenCalledTimes(2);
  expect(postMessage.mock.calls.map(([message]) => message.id)).toEqual([1, 2]);
});
