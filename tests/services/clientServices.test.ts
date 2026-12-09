import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { readTextStream } from '../../src/services/textStream.js';
const testPhoto = () => new Blob(['photo'], { type: 'image/webp' });

class MockFileReader {
  result = '';
  onload?: () => void;
  readAsDataURL(_blob: Blob) {
    this.result = 'data:image/webp;base64,UklGRg==';
    queueMicrotask(() => this.onload?.());
  }
}

const { api } = vi.hoisted(() => ({ api: { post: vi.fn(), delete: vi.fn(), put: vi.fn() } }));
vi.mock('../../src/lib/apiClient.js', () => ({ api }));
import { uploadCarImages } from '../../src/lib/storage.js';

afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });
beforeEach(() => { api.post.mockReset(); api.delete.mockReset().mockResolvedValue({ ok: true }); });
it('decodes multibyte UTF-8 across packet boundaries', async () => {
  const bytes = new TextEncoder().encode('Hola, vehículo 🚗');
  const body = new ReadableStream<Uint8Array<ArrayBuffer>>({ start(controller) {
    for (const byte of bytes) controller.enqueue(Uint8Array.of(byte));
    controller.close();
  } });
  let text = '';
  for await (const chunk of readTextStream(new Response(body))) text += chunk;
  expect(text).toBe('Hola, vehículo 🚗');
  expect(body.locked).toBe(false);
});
it('cancels a pending read when the caller aborts', async () => {
  const cancel = vi.fn();
  const body = new ReadableStream<Uint8Array<ArrayBuffer>>({ cancel });
  const controller = new AbortController();
  const iterator = readTextStream(new Response(body), controller.signal);
  const pending = iterator.next();
  controller.abort();
  await expect(pending).rejects.toMatchObject({ name: 'AbortError' });
  expect(cancel).toHaveBeenCalledOnce();
  expect(body.locked).toBe(false);
});
it('cleans every successful upload when another file in the batch fails', async () => {
  vi.stubGlobal('FileReader', MockFileReader);
  api.post.mockResolvedValueOnce({ ok: true, url: 'https://photos.example/autos/1.webp' })
    .mockRejectedValueOnce(new Error('upload failed')).mockResolvedValueOnce({ ok: true, url: 'https://photos.example/autos/3.webp' });
  await expect(uploadCarImages([testPhoto(), testPhoto(), testPhoto()])).rejects.toThrow('upload failed');
  expect(api.delete).toHaveBeenCalledWith('/api/upload', { urls: ['https://photos.example/autos/1.webp', 'https://photos.example/autos/3.webp'] });
});

it('falla si el servidor confirma la subida con una URL inválida', async () => {
  vi.stubGlobal('FileReader', MockFileReader);
  api.post.mockResolvedValue({ ok: true, url: 'blob:local' });
  await expect(uploadCarImages([testPhoto()])).rejects.toThrow('No se pudo confirmar la subida');
  expect(api.delete).not.toHaveBeenCalled();
});

it('encodes full and thumbnail sizes from one decoded image in a single upload request', async () => {
  const canvases: { width: number; height: number }[] = [];
  vi.stubGlobal('document', { createElement: () => {
    const canvas = { width: 0, height: 0, getContext: () => ({ fillRect: vi.fn(), drawImage: vi.fn() }),
      toDataURL: () => `data:image/jpeg;base64,${canvas.width}x${canvas.height}` };
    canvases.push(canvas);
    return canvas;
  } });
  vi.stubGlobal('Image', class {
    naturalWidth = 2400;
    naturalHeight = 1800;
    onload?: () => void;
    set src(_value: string) { queueMicrotask(() => this.onload?.()); }
  });
  vi.stubGlobal('FileReader', class extends MockFileReader {
    readAsDataURL() { this.result = 'data:image/jpeg;base64,original'; queueMicrotask(() => this.onload?.()); }
  });
  api.post.mockResolvedValue({ ok: true, url: 'https://photos.example/autos/new-full.jpg' });
  await expect(uploadCarImages([testPhoto()])).resolves.toEqual(['https://photos.example/autos/new-full.jpg']);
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
    onload?: () => void;
    set src(_value: string) { queueMicrotask(() => this.onload?.()); }
  });
  vi.stubGlobal('FileReader', class extends MockFileReader {
    readAsDataURL() { this.result = 'data:image/jpeg;base64,original'; queueMicrotask(() => this.onload?.()); }
  });
  api.post.mockResolvedValue({ ok: true, url: 'https://photos.example/autos/original.jpg' });
  await uploadCarImages([testPhoto()]);
  expect(api.post).toHaveBeenCalledExactlyOnceWith('/api/upload', {
    dataUrl: 'data:image/jpeg;base64,compressed', autoId: null,
  });
});

it('sends both asynchronously encoded images without reading them as base64', async () => {
  const original = new Blob(['original-photo'], { type: 'image/jpeg' });
  const encodings: string[] = [];
  const readAsDataURL = vi.fn();
  const createUrl = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:original-photo');
  const revokeUrl = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
  vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0,
    getContext: () => ({ fillRect: vi.fn(), drawImage: vi.fn() }),
    toDataURL: () => { throw new Error('Synchronous encoder must not be used'); },
    toBlob: (callback: BlobCallback, type: string) => { encodings.push(type); queueMicrotask(() => callback(new Blob(['encoded'], { type }))); },
  }) });
  vi.stubGlobal('Image', class { naturalWidth = 4032; naturalHeight = 3024;
    onload?: () => void;
    set src(value: string) { expect(value).toBe('blob:original-photo'); queueMicrotask(() => this.onload?.()); } });
  vi.stubGlobal('FileReader', class { readAsDataURL = readAsDataURL; });
  api.post.mockResolvedValue({ ok: true, url: 'https://photos.example/upload.jpg' });
  await uploadCarImages([original]);
  expect(encodings).toEqual(['image/jpeg', 'image/jpeg']);
  expect(readAsDataURL).not.toHaveBeenCalled();
  expect(createUrl).toHaveBeenCalledOnce();
  expect(revokeUrl).toHaveBeenCalledExactlyOnceWith('blob:original-photo');
  expect(api.post).toHaveBeenCalledExactlyOnceWith('/api/upload', undefined, {
    body: expect.any(Blob),
    headers: { 'Content-Type': 'application/octet-stream', 'x-photo-mime-type': 'image/jpeg', 'x-photo-full-length': '7' },
  });
  expect(await api.post.mock.calls[0][2].body.text()).toBe('encodedencoded');
});
