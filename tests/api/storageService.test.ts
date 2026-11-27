import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { CopyObjectCommandInput, DeleteObjectsCommandInput, GetObjectCommandInput, HeadObjectCommandInput, PutObjectCommandInput } from '@aws-sdk/client-s3';
const { send, enqueue } = vi.hoisted(() => ({ send: vi.fn(), enqueue: vi.fn() }));
vi.mock('../../api/_repositories/mediaCleanupRepository.js', () => ({ enqueueMediaCleanup: enqueue }));
vi.mock('@aws-sdk/client-s3', () => ({
  S3Client: class { send = send; },
  GetObjectCommand: class { constructor(readonly input: GetObjectCommandInput) {} },
  HeadObjectCommand: class { constructor(readonly input: HeadObjectCommandInput) {} },
  CopyObjectCommand: class {
    middlewareStack = { add: vi.fn() };
    constructor(readonly input: CopyObjectCommandInput) {}
  },
  PutObjectCommand: class { constructor(readonly input: PutObjectCommandInput) {} },
  DeleteObjectsCommand: class { constructor(readonly input: DeleteObjectsCommandInput) {} },
}));
import { readImageForEditing, deleteImagesFromR2, uploadImage, uploadImagePair, resetR2ClientForTests, copyStoredPhotoPair } from '../../api/_services/storageService.js';
beforeEach(() => { resetR2ClientForTests(); enqueue.mockReset().mockResolvedValue(1); send.mockReset().mockResolvedValue({}); for(const key of ['R2_ACCOUNT_ID','R2_ACCESS_KEY_ID','R2_SECRET_ACCESS_KEY','R2_BUCKET_NAME']) vi.stubEnv(key,'test'); vi.stubEnv('R2_PUBLIC_URL','https://photos.example'); });
afterEach(() => { resetR2ClientForTests(); vi.unstubAllEnvs(); });
it('lee para edición sólo objetos propios sin descargar URLs arbitrarias', async () => {
  for (const url of ['https://photos.example.evil/autos/a.webp', 'https://other.example/autos/a.webp',
    'https://photos.example/private/a.webp', 'https://photos.example/autos/a.webp?v=1', 'https://photos.example/autos/%2e%2e%2fprivate.webp']) {
    await expect(readImageForEditing(url)).rejects.toMatchObject({ status: 400 });
  }
  expect(send).not.toHaveBeenCalled();
  send.mockResolvedValue({ ContentType: 'image/webp', ContentLength: 3,
    Body: { transformToByteArray: async () => Buffer.from('abc') } });
  await expect(readImageForEditing('https://photos.example/autos/a.webp')).resolves.toBe('data:image/webp;base64,YWJj');
  expect(send.mock.calls[0][0].input).toEqual({ Bucket: 'test', Key: 'autos/a.webp' });
});
it('skips external references without sending deletion requests to another origin', async () => {
  await expect(deleteImagesFromR2(['https://foreign.example/autos/a.webp','https://photos.example.evil/autos/a.webp'])).resolves.toBeUndefined();
  expect(send).not.toHaveBeenCalled();
});
it('lee una foto histórica por la misma clave y rechaza una respuesta superior al límite de Vercel', async () => {
  vi.stubEnv('R2_LEGACY_PUBLIC_URLS', 'https://legacy.example/media');
  const body = { destroy: vi.fn(), transformToByteArray: vi.fn() };
  send.mockResolvedValue({ ContentType: 'image/webp', ContentLength: 4_000_000, Body: body });
  await expect(readImageForEditing('https://legacy.example/media/autos/a.webp')).rejects.toMatchObject({ status: 413 });
  expect(send.mock.calls[0][0].input.Key).toBe('autos/a.webp');
  expect(body.destroy).toHaveBeenCalledOnce();
  expect(body.transformToByteArray).not.toHaveBeenCalled();
});
it('still rejects invalid paths and query strings on the owned origin', async () => {
  for(const url of ['https://photos.example/private/key','https://photos.example/autos/a.webp?v=1']) {
    await expect(deleteImagesFromR2([url])).rejects.toMatchObject({status:400});
  }
  expect(send).not.toHaveBeenCalled();
});
it('cleans owned photos in a mixed batch without foreign references blocking them', async () => {
  await deleteImagesFromR2(['https://foreign.example/a.webp','https://photos.example/autos/old.webp']);
  expect(send.mock.calls[0][0].input.Delete.Objects).toEqual([{ Key:'autos/old.webp' }]);
});
it('propagates per-object R2 deletion errors', async () => {
  send.mockResolvedValue({ Errors: [{ Key:'autos/a.webp',Code:'AccessDenied' }] });
  await expect(deleteImagesFromR2(['https://photos.example/autos/a.webp'])).rejects.toThrow('No se pudieron');
});
it('does not upload without a usable public base URL', async () => {
  vi.stubEnv('R2_PUBLIC_URL','');
  await expect(uploadImage(Buffer.from('x'),'image/webp','autos/a.webp')).rejects.toMatchObject({status:503});
  expect(send).not.toHaveBeenCalled();
});
it('does not upload without a configured bucket name', async () => {
  vi.stubEnv('R2_BUCKET_NAME','');
  await expect(uploadImage(Buffer.from('x'),'image/webp','autos/a.webp')).rejects.toThrow();
  expect(send).not.toHaveBeenCalled();
});

const fullKey = 'autos/uploads/foto-00000000-0000-4000-8000-000000000001-full.webp';
const thumbnailKey = fullKey.replace('-full.', '-thumb.');
const image = { buffer: Buffer.from('full'), mimeType: 'image/webp' };
const thumbnail = { buffer: Buffer.from('thumb'), mimeType: 'image/webp' };

it('verifies each copy and reuses a matching target when a relocation is retried', async () => {
  const target = fullKey.replace('/uploads/', '/00000000-0000-4000-8000-000000000002/');
  const attributes = { ETag: '"image-content"', ContentLength: 4, ContentType: 'image/webp' };
  const objects = new Map([[fullKey, attributes], [thumbnailKey, attributes]]);
  send.mockImplementation(async ({ input }) => {
    if (input.CopySource) {
      objects.set(input.Key, objects.get(input.CopySource.slice('test/'.length))!);
      return {};
    }
    if (!objects.has(input.Key)) throw Object.assign(new Error('missing'), { $metadata: { httpStatusCode: 404 } });
    return objects.get(input.Key);
  });
  const signal = AbortSignal.timeout(5000);
  await copyStoredPhotoPair(fullKey, target, signal);
  expect(send.mock.calls.filter(([cmd]) => cmd.input.CopySource)).toHaveLength(2);
  expect(objects.get(target.replace('-full.', '-thumb.'))).toEqual(attributes);
  send.mockClear();
  await copyStoredPhotoPair(fullKey, target, signal);
  expect(send.mock.calls.filter(([cmd]) => cmd.input.CopySource)).toHaveLength(0);
  objects.set(target.replace('-full.', '-thumb.'), { ...attributes, ETag: '"different-content"' });
  await expect(copyStoredPhotoPair(fullKey, target, signal)).rejects.toThrow('no coincide');
});

it('uploads both immutable variants before returning the original URL', async () => {
  await expect(uploadImagePair(image, thumbnail, fullKey)).resolves.toBe(`https://photos.example/${fullKey}`);
  expect(send.mock.calls.map(([command]) => command.input)).toEqual([
    expect.objectContaining({ Key: fullKey, Body: image.buffer, CacheControl: 'public, max-age=31536000, immutable' }),
    expect.objectContaining({ Key: thumbnailKey, Body: thumbnail.buffer, CacheControl: 'public, max-age=31536000, immutable' }),
  ]);
});

it('confirms a resumed pair without overwriting or deleting a previously uploaded variant', async () => {
  send.mockRejectedValueOnce({ $metadata: { httpStatusCode: 412 } }).mockResolvedValueOnce({});
  await expect(uploadImagePair(image, thumbnail, fullKey, true)).resolves.toBe(`https://photos.example/${fullKey}`);
  expect(send.mock.calls.map(([command]) => command.input)).toEqual([
    expect.objectContaining({ Key: fullKey, IfNoneMatch: '*' }),
    expect.objectContaining({ Key: thumbnailKey, IfNoneMatch: '*' }),
  ]);
});

it('defers cleanup of a partial resumable upload until the retry window closes', async () => {
  send.mockResolvedValueOnce({}).mockRejectedValueOnce(new Error('put failed'));
  await expect(uploadImagePair(image, thumbnail, fullKey, true)).rejects.toThrow('put failed');
  expect(send).toHaveBeenCalledTimes(2);
  expect(enqueue).toHaveBeenCalledExactlyOnceWith([`https://photos.example/${fullKey}`], 'Subida incompleta.', expect.any(String));
  expect(Date.parse(enqueue.mock.calls[0][2])).toBeGreaterThan(Date.now() + 30 * 86_400_000);
});

it.each([0, 1])('compensates both new keys if variant %i fails', async failedIndex => {
  send.mockImplementationOnce(() => failedIndex === 0 ? Promise.reject(new Error('put failed')) : Promise.resolve({}))
    .mockImplementationOnce(() => failedIndex === 1 ? Promise.reject(new Error('put failed')) : Promise.resolve({}));
  await expect(uploadImagePair(image, thumbnail, fullKey)).rejects.toThrow('put failed');
  expect(send.mock.calls[2][0].input.Delete.Objects).toEqual([{ Key: fullKey }, { Key: thumbnailKey }]);
});

it('expands cleanup only for the explicit new full-photo contract', async () => {
  await deleteImagesFromR2([`https://photos.example/${fullKey}`, 'https://photos.example/autos/old-full.webp']);
  expect(send.mock.calls[0][0].input.Delete.Objects).toEqual([
    { Key: fullKey }, { Key: thumbnailKey }, { Key: 'autos/old-full.webp' },
  ]);
});

it('persists failed rollback and preserves the original upload error', async () => {
  const log = vi.spyOn(console, 'error').mockImplementation(() => {});
  send.mockResolvedValueOnce({}).mockRejectedValueOnce(new Error('put failed'))
    .mockRejectedValueOnce(new Error('delete failed'));
  try {
    await expect(uploadImagePair(image, thumbnail, fullKey)).rejects.toThrow('put failed');
    expect(enqueue).toHaveBeenCalledWith([`https://photos.example/${fullKey}`], 'delete failed');
    expect(log).not.toHaveBeenCalled();
  } finally {
    log.mockRestore();
  }
});

it('registra ambos fallos si tampoco puede persistir la compensación, conservando el error de subida', async () => {
  const log = vi.spyOn(console, 'error').mockImplementation(() => {});
  send.mockResolvedValueOnce({}).mockRejectedValueOnce(new Error('put failed')).mockRejectedValueOnce(new Error('delete failed'));
  enqueue.mockRejectedValueOnce(new Error('SQL unavailable'));
  try {
    await expect(uploadImagePair(image, thumbnail, fullKey)).rejects.toThrow('put failed');
    expect(log).toHaveBeenCalledWith(expect.any(String), expect.objectContaining({ cleanupError: 'delete failed', queueError: 'SQL unavailable' }));
  } finally {
    log.mockRestore();
  }
});
