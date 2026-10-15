import { beforeEach, expect, it, vi } from 'vitest';
const mocks = vi.hoisted(() => ({ update: vi.fn(), remove: vi.fn(), empty: vi.fn(), referenced: vi.fn(), pending: vi.fn(), complete: vi.fn(), failed: vi.fn(), storage: vi.fn(), waitUntil: vi.fn() }));
vi.mock('../../api/_repositories/autosRepository.js', () => ({ updateAuto: mocks.update, permanentlyDeleteAuto: mocks.remove, emptyTrash: mocks.empty, getReferencedPhotos: mocks.referenced }));
vi.mock('../../api/_repositories/configRepository.js', () => ({ updateConfig: vi.fn() }));
vi.mock('../../api/_services/configService.js', () => ({ getExchangeRate: vi.fn() }));
vi.mock('../../api/_services/flyerAnalysisService.js', () => ({ scanCarForFinancing: vi.fn() }));
vi.mock('../../api/_lib/dataCache.js', () => ({ invalidateData: vi.fn(), rememberData: vi.fn() }));
vi.mock('../../api/_repositories/mediaCleanupRepository.js', () => ({ getPendingMediaCleanupJobs: mocks.pending, markMediaCleanupComplete: mocks.complete, markMediaCleanupFailed: mocks.failed }));
vi.mock('../../api/_services/storageService.js', () => ({ deleteImagesFromR2: mocks.storage }));
vi.mock('@vercel/functions', () => ({ waitUntil: mocks.waitUntil }));
import { updateAuto, permanentlyDeleteAuto, emptyTrash } from '../../api/_services/autoService.js';

const urls = ['https://photos.example/autos/old.webp'];
beforeEach(() => {
  vi.clearAllMocks();
  mocks.update.mockResolvedValue({ id: 'one', cleanup_job_id: 8, cleanup_urls: urls });
  mocks.remove.mockResolvedValue({ id: 'one' });
  mocks.empty.mockResolvedValue({ count: 3 });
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
