import { beforeEach, expect, it, vi } from 'vitest';
const mocks = vi.hoisted(() => ({
  pending: vi.fn(), complete: vi.fn(), failed: vi.fn(), referenced: vi.fn(), remove: vi.fn(),
}));
vi.mock('../../api/_repositories/mediaCleanupRepository.js', () => ({
  getPendingMediaCleanupJobs: mocks.pending,
  markMediaCleanupComplete: mocks.complete,
  markMediaCleanupFailed: mocks.failed,
}));
vi.mock('../../api/_repositories/autosRepository.js', () => ({ getReferencedPhotos: mocks.referenced }));
vi.mock('../../api/_services/storageService.js', () => ({ deleteImagesFromR2: mocks.remove }));
import { retryPendingMediaCleanup } from '../../api/_services/autoService.js';
import mediaCleanup from '../../api/maintenance/media-cleanup.js';

beforeEach(() => {
  vi.resetAllMocks();
  mocks.referenced.mockResolvedValue([]);
  mocks.complete.mockResolvedValue(undefined);
  mocks.failed.mockResolvedValue(undefined);
});

it('completes durable cleanup jobs after deleting unreferenced images', async () => {
  mocks.pending.mockResolvedValue([{ id: 4, urls: ['https://photos.example/autos/4.webp'] }]);
  mocks.remove.mockResolvedValue(undefined);
  expect(await retryPendingMediaCleanup()).toEqual({ processed: 1, completed: 1, pending: 0 });
  expect(mocks.complete).toHaveBeenCalledWith(4);
  expect(mocks.failed).not.toHaveBeenCalled();
});

it('retains failed jobs with retry metadata', async () => {
  mocks.pending.mockResolvedValue([{ id: 5, urls: ['https://photos.example/autos/5.webp'] }]);
  mocks.remove.mockRejectedValue(new Error('R2 unavailable'));
  const log = vi.spyOn(console, 'error').mockImplementation(() => {});
  expect(await retryPendingMediaCleanup()).toEqual({ processed: 1, completed: 0, pending: 1 });
  expect(mocks.failed).toHaveBeenCalledWith(5, 'R2 unavailable');
  expect(mocks.complete).not.toHaveBeenCalled();
  log.mockRestore();
});

it('protects the reconciliation endpoint with CRON_SECRET', async () => {
  vi.stubEnv('CRON_SECRET', 'cron-secret');
  const response = () => ({ statusCode: 200, headers: {},
    setHeader(key, value) { this.headers[key] = value; },
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; } });
  let res = response();
  await mediaCleanup({ method: 'GET', headers: {} }, res);
  expect(res.statusCode).toBe(401);
  expect(mocks.pending).not.toHaveBeenCalled();
  mocks.pending.mockResolvedValue([]);
  res = response();
  await mediaCleanup({ method: 'GET', headers: { authorization: 'Bearer cron-secret' } }, res);
  expect(res.body).toEqual({ processed: 0, completed: 0, pending: 0 });
  vi.unstubAllEnvs();
});
