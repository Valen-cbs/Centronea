import { beforeEach, expect, it, vi } from 'vitest';
const mocks = vi.hoisted(() => ({ update: vi.fn(), remove: vi.fn(), empty: vi.fn(), purge: vi.fn(), referenced: vi.fn(), pending: vi.fn(), complete: vi.fn(), failed: vi.fn(), storage: vi.fn(), waitUntil: vi.fn() }));
vi.mock('../../api/_repositories/autosRepository.js', () => ({ updateAuto: mocks.update, permanentlyDeleteAuto: mocks.remove, emptyTrash: mocks.empty, purgeExpiredTrash: mocks.purge, getReferencedPhotos: mocks.referenced }));
vi.mock('../../api/_repositories/configRepository.js', () => ({ updateConfig: vi.fn() }));
vi.mock('../../api/_services/configService.js', () => ({ getExchangeRate: vi.fn() }));
vi.mock('../../api/_services/flyerAnalysisService.js', () => ({ scanCarForFinancing: vi.fn() }));
vi.mock('../../api/_lib/dataCache.js', () => ({ invalidateData: vi.fn(), rememberData: vi.fn() }));
vi.mock('../../api/_repositories/mediaCleanupRepository.js', () => ({ getPendingMediaCleanupJobs: mocks.pending, markMediaCleanupComplete: mocks.complete, markMediaCleanupFailed: mocks.failed }));
vi.mock('../../api/_services/storageService.js', () => ({ deleteImagesFromR2: mocks.storage }));
vi.mock('@vercel/functions', () => ({ waitUntil: mocks.waitUntil }));
import { updateAuto, permanentlyDeleteAuto, emptyTrash, purgeExpiredTrash } from '../../api/_services/autoService.js';

const urls = ['https://photos.example/autos/old.webp'];
beforeEach(() => {
  vi.clearAllMocks();
  mocks.update.mockResolvedValue({ id: 'one', cleanup_job_id: 8, cleanup_urls: urls });
  mocks.remove.mockResolvedValue({ id: 'one' });
  mocks.empty.mockResolvedValue({ count: 3 });
  mocks.purge.mockResolvedValue(2);
  mocks.referenced.mockResolvedValue([]);
  mocks.pending.mockResolvedValue([{ id: 8, urls }]);
  mocks.complete.mockResolvedValue();
  mocks.failed.mockResolvedValue();
});

it.each(['update', 'permanent-delete', 'empty-trash'])('confirms %s without waiting for R2 and keeps cleanup alive with waitUntil', async action => {
  let finish;
  mocks.storage.mockImplementation(() => new Promise(resolve => { finish = resolve; }));
  const result = action === 'update' ? await updateAuto('one', { fotos: [] }) : action === 'permanent-delete' ? await permanentlyDeleteAuto('one') : await emptyTrash();
  expect(result.ok).toBe(true);
  expect(result.version).toBeDefined();
  expect(mocks.waitUntil).toHaveBeenCalledOnce();
  await vi.waitFor(() => expect(mocks.storage).toHaveBeenCalledWith(urls));
  expect(mocks.complete).not.toHaveBeenCalled();
  finish();
  await mocks.waitUntil.mock.calls[0][0];
  expect(mocks.complete).toHaveBeenCalledWith(8);
});

it('retains a durable retry when R2 fails after the vehicle was saved', async () => {
  const log = vi.spyOn(console, 'error').mockImplementation(() => {});
  mocks.storage.mockRejectedValue(new Error('R2 unavailable'));
  await expect(updateAuto('one', { fotos: [] })).resolves.toMatchObject({ ok: true });
  await mocks.waitUntil.mock.calls[0][0];
  expect(mocks.failed).toHaveBeenCalledWith(8, 'R2 unavailable');
  expect(mocks.complete).not.toHaveBeenCalled();
  log.mockRestore();
});

it('confirms expired trash deletion before R2 finishes and retries old media jobs even when no rows expire', async () => {
  let finish;
  mocks.storage.mockImplementation(() => new Promise(resolve => { finish = resolve; }));
  await expect(purgeExpiredTrash(30)).resolves.toEqual({ ok: true, purged: 2 });
  expect(mocks.purge).toHaveBeenCalledWith(30);
  expect(mocks.waitUntil).toHaveBeenCalledOnce();
  await vi.waitFor(() => expect(mocks.storage).toHaveBeenCalledWith(urls));
  expect(mocks.complete).not.toHaveBeenCalled();
  finish();
  await mocks.waitUntil.mock.calls[0][0];
  expect(mocks.complete).toHaveBeenCalledWith(8);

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
