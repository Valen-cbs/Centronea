import type * as Storage from '../../api/_services/storageService.js';
import { beforeEach, expect, it, vi } from 'vitest';
const mocks = vi.hoisted(() => ({ update: vi.fn(), remove: vi.fn(), empty: vi.fn(), purge: vi.fn(), revision: vi.fn(), referenced: vi.fn(), pending: vi.fn(), complete: vi.fn(), failed: vi.fn(), enqueue: vi.fn(), storage: vi.fn(), flyer: vi.fn(), waitUntil: vi.fn() }));
vi.mock('../../api/_repositories/autosRepository.js', () => ({ updateAuto: mocks.update, permanentlyDeleteAuto: mocks.remove, emptyTrash: mocks.empty, purgeExpiredTrash: mocks.purge, getReferencedPhotos: mocks.referenced }));
vi.mock('../../api/_repositories/configRepository.js', () => ({ getCatalogRevision: mocks.revision }));
vi.mock('../../api/_services/configService.js', () => ({ getExchangeRate: vi.fn() }));
vi.mock('../../api/_services/flyerAnalysisService.js', () => ({ scanCarForFinancing: mocks.flyer }));
vi.mock('../../api/_lib/dataCache.js', () => ({ invalidateData: vi.fn(), rememberData: vi.fn() }));
vi.mock('../../api/_repositories/mediaCleanupRepository.js', () => ({ claimMediaCleanupJobs: mocks.pending, markMediaCleanupComplete: mocks.complete, markMediaCleanupFailed: mocks.failed, enqueueMediaCleanup: mocks.enqueue }));
vi.mock('../../api/_services/storageService.js', () => ({ deleteImagesFromR2: mocks.storage }));
vi.mock('@vercel/functions', () => ({ waitUntil: mocks.waitUntil }));
import { updateAuto, permanentlyDeleteAuto, emptyTrash, purgeExpiredTrash, retryPendingMediaCleanup, removeOrQueueUnusedImages } from '../../api/_services/autoService.js';
import { HttpError } from '../../api/_lib/httpError.js';

const car: Parameters<typeof updateAuto>[1] = {
  marca: 'Ford', modelo: 'Focus', color: '', combustible: '', transmision: '', ubicacion: '',
  anio: 2020, kilometros: 0, precio: null, precio_ars: null, descripcion: '', estado: 'Usado',
  tipo_vehiculo: 'auto', propietario: null, propietario_entidad: null, fotos: [],
};
const urls = ['https://photos.example/autos/old.webp'];
const job = { id: 8, urls, lease: '2026-11-22 12:10:00+00' };
beforeEach(() => {
  vi.clearAllMocks();
  mocks.storage.mockReset().mockResolvedValue(undefined);
  mocks.flyer.mockReset().mockResolvedValue(null);
  mocks.update.mockResolvedValue({ id: 'one', cleanup_job_id: 8, cleanup_urls: urls });
  mocks.remove.mockResolvedValue({ id: 'one' });
  mocks.empty.mockResolvedValue({ count: 3 });
  mocks.purge.mockResolvedValue(2);
  mocks.referenced.mockResolvedValue([]);
  mocks.pending.mockResolvedValue([job]);
  mocks.complete.mockResolvedValue(true);
  mocks.failed.mockResolvedValue(undefined);
  mocks.enqueue.mockReset().mockResolvedValue(8);
  mocks.revision.mockResolvedValue('31');
});

it('persiste la compensación tras una falla de R2 y vuelve a comprobar referencias al reintentar', async () => {
  mocks.storage.mockRejectedValueOnce(new Error('R2 no disponible'));
  await expect(removeOrQueueUnusedImages(urls)).resolves.toBeUndefined();
  expect(mocks.enqueue).toHaveBeenCalledExactlyOnceWith(urls, 'R2 no disponible');

  mocks.referenced.mockResolvedValue(urls);
  await expect(retryPendingMediaCleanup()).resolves.toEqual({ processed: 1, completed: 1, pending: 0 });
  expect(mocks.storage).toHaveBeenLastCalledWith([]);
  expect(mocks.complete).toHaveBeenCalledExactlyOnceWith(job);
});

it('rechaza una URL inválida sin encolar un reintento permanente', async () => {
  mocks.storage.mockRejectedValueOnce(new HttpError(400, 'Ruta inválida'));
  await expect(removeOrQueueUnusedImages(urls)).rejects.toMatchObject({ status: 400 });
  expect(mocks.enqueue).not.toHaveBeenCalled();
});

it.each(['permanent-delete', 'empty-trash'])('confirms %s without waiting for R2 and keeps due cleanup alive with waitUntil', async action => {
  const { promise, resolve: finish } = Promise.withResolvers<void>();
  mocks.storage.mockReturnValue(promise);
  const result = action === 'permanent-delete' ? await permanentlyDeleteAuto('one') : await emptyTrash();
  expect(result.ok).toBe(true);
  expect(result.version).toBe('31');
  expect(mocks.waitUntil).toHaveBeenCalledOnce();
  await vi.waitFor(() => expect(mocks.storage).toHaveBeenCalledWith(urls));
  expect(mocks.complete).not.toHaveBeenCalled();
  finish();
  await mocks.waitUntil.mock.calls[0][0];
  expect(mocks.complete).toHaveBeenCalledWith(job);
});

it('retains a durable retry when R2 fails after the vehicle was saved', async () => {
  const log = vi.spyOn(console, 'error').mockImplementation(() => {});
  mocks.storage.mockRejectedValue(new Error('R2 unavailable'));
  await expect(updateAuto('one', car)).resolves.toMatchObject({ ok: true });
  expect(mocks.storage).not.toHaveBeenCalled();
  await expect(retryPendingMediaCleanup()).resolves.toEqual({ processed: 1, completed: 0, pending: 1 });
  expect(mocks.failed).toHaveBeenCalledWith(job, 'R2 unavailable');
  expect(mocks.complete).not.toHaveBeenCalled();
  log.mockRestore();
});

it('confirms expired trash deletion before R2 finishes and retries old media jobs even when no rows expire', async () => {
  const { promise, resolve: finish } = Promise.withResolvers<void>();
  mocks.storage.mockReturnValue(promise);
  await expect(purgeExpiredTrash(30)).resolves.toEqual({ ok: true, purged: 2 });
  expect(mocks.purge).toHaveBeenCalledWith(30);
  expect(mocks.waitUntil).toHaveBeenCalledOnce();
  await vi.waitFor(() => expect(mocks.storage).toHaveBeenCalledWith(urls));
  expect(mocks.complete).not.toHaveBeenCalled();
  finish();
  await mocks.waitUntil.mock.calls[0][0];
  expect(mocks.complete).toHaveBeenCalledWith(job);

  mocks.purge.mockResolvedValueOnce(0);
  mocks.pending.mockResolvedValueOnce([]);
  await expect(purgeExpiredTrash()).resolves.toEqual({ ok: true, purged: 0 });
  await mocks.waitUntil.mock.calls[1][0];
  expect(mocks.pending).toHaveBeenCalledTimes(2);
});

it('keeps a successful purge successful if the durable media queue is temporarily unavailable', async () => {
  const log = vi.spyOn(console, 'error').mockImplementation(() => {});
  mocks.pending.mockRejectedValueOnce(new Error('Queue temporarily unavailable'));
  await expect(purgeExpiredTrash()).resolves.toEqual({ ok: true, purged: 2 });
  await expect(mocks.waitUntil.mock.calls[0][0]).resolves.toBeUndefined();
  expect(log).toHaveBeenCalledWith('[media cleanup] Reintento durable pendiente:', 'Queue temporarily unavailable');
  log.mockRestore();
});

it('confirms a committed write if the auxiliary revision read fails without inventing a version', async () => {
  const log = vi.spyOn(console, 'error').mockImplementation(() => {});
  mocks.storage.mockResolvedValue(undefined);
  mocks.revision.mockRejectedValueOnce(new Error('Temporary read failure'));
  await expect(updateAuto('one', car)).resolves.toMatchObject({ ok: true, version: null });
  expect(log).toHaveBeenCalledWith('[catalog] Mutación confirmada; no se pudo leer su revisión:', 'Temporary read failure');
  expect(mocks.storage).not.toHaveBeenCalled();
  log.mockRestore();
});

it('protege la foto que sigue referenciada por el dominio anterior', async () => {
  const oldUrl = 'https://legacy.example/autos/old.webp';
  vi.stubEnv('R2_PUBLIC_URL', 'https://photos.example');
  vi.stubEnv('R2_LEGACY_PUBLIC_URLS', 'https://legacy.example');
  try {
    mocks.referenced.mockResolvedValue([oldUrl]);
    await removeOrQueueUnusedImages(urls);
    expect(mocks.referenced).toHaveBeenCalledWith([...urls, oldUrl]);
    expect(mocks.storage).toHaveBeenCalledWith([]);
  } finally { vi.unstubAllEnvs(); }
});

it('does not acknowledge a mutation whose SQL transaction failed', async () => {
  mocks.update.mockRejectedValueOnce(new Error('Atomic revision trigger failed'));
  await expect(updateAuto('one', car)).rejects.toThrow('Atomic revision trigger failed');
  expect(mocks.revision).not.toHaveBeenCalled();
});

it('completes an external-only cleanup job using the real storage filter', async () => {
  const { deleteImagesFromR2 } = await vi.importActual<typeof Storage>('../../api/_services/storageService.js');
  vi.stubEnv('R2_PUBLIC_URL', 'https://photos.example');
  mocks.storage.mockImplementation(deleteImagesFromR2);
  const externalJob = { ...job, id: 11, urls: ['https://external.example/old.webp'] };
  mocks.pending.mockResolvedValueOnce([externalJob]);
  try {
    await expect(retryPendingMediaCleanup()).resolves.toEqual({ processed: 1, completed: 1, pending: 0 });
    expect(mocks.complete).toHaveBeenCalledWith(externalJob);
    expect(mocks.failed).not.toHaveBeenCalled();
  } finally { vi.unstubAllEnvs(); }
});

it('handles a failed background flyer task without rejecting a successful vehicle save', async () => {
  const log = vi.spyOn(console, 'error').mockImplementation(() => {});
  mocks.update.mockResolvedValueOnce({ id: 'one', added_urls: ['https://photos.example/autos/new.webp'] });
  mocks.flyer.mockRejectedValueOnce(new Error('Provider unavailable'));
  try {
    await expect(updateAuto('one', { ...car, fotos: ['https://photos.example/autos/new.webp'] })).resolves.toMatchObject({ ok: true });
    await Promise.all(mocks.waitUntil.mock.calls.map(([task]) => task));
    expect(log).toHaveBeenCalledWith('[Flyer Scan Background Error]:', 'Provider unavailable');
  } finally { log.mockRestore(); }
});

it.each(['reorder', 'remove-normal'])('does not dispatch OCR after %s when SQL confirms it is unnecessary', async scenario => {
  mocks.update.mockResolvedValueOnce({ id: 'one', needs_flyer_scan: false, photos_changed: scenario !== 'reorder', cleanup_urls: scenario === 'reorder' ? [] : urls });
  await updateAuto('one', { ...car, fotos: ['https://photos.example/autos/plate.webp'] });
  await Promise.all(mocks.waitUntil.mock.calls.map(([task]) => task));
  expect(mocks.flyer).not.toHaveBeenCalled();
});
