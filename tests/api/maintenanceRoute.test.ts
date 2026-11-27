import { createApiResponse, invokeApiRoute, type TestRequest } from '../helpers/http.js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ catalog: vi.fn(), purge: vi.fn(), flyers: vi.fn(), pruneUsage: vi.fn(), pruneReceipts: vi.fn(), weeklyReview: vi.fn(), relocate: vi.fn(), invalidate: vi.fn(), waitUntil: vi.fn() }));
vi.mock('../../api/_services/autoService.js', () => ({
  getCatalog: mocks.catalog,
  purgeExpiredTrash: mocks.purge,
  createAuto: vi.fn(),
  emptyTrash: vi.fn(),
}));
vi.mock('../../api/_services/flyerAnalysisService.js', () => ({ processPendingFlyerJobs: mocks.flyers }));
vi.mock('../../api/_repositories/aiOperationsRepository.js', () => ({ pruneAiUsage: mocks.pruneUsage }));
vi.mock('../../api/_repositories/adminOperationRepository.js', () => ({ pruneAdminOperationReceipts: mocks.pruneReceipts }));
vi.mock('../../api/_services/aiCatalogService.js', () => ({ runWeeklyCatalogReview: mocks.weeklyReview }));
vi.mock('../../api/_services/photoRelocationService.js', () => ({ relocateLegacyVehiclePhotos: mocks.relocate }));
vi.mock('@vercel/functions', () => ({ waitUntil: mocks.waitUntil, invalidateByTag: mocks.invalidate }));
import handler from '../../api/autos.js';

const secret = 'independent-daily-maintenance-secret';
const authorization = `Bearer ${secret}`;
function call({ method = 'GET', query = { action: 'maintenance' }, headers = {} }: TestRequest = {}) {
  return invokeApiRoute(handler, { method, query, headers }, createApiResponse());
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv('CRON_SECRET', secret);
  mocks.purge.mockResolvedValue({ ok: true, purged: 3 });
  mocks.flyers.mockResolvedValue({ processed: 0 });
  mocks.pruneUsage.mockResolvedValue(undefined);
  mocks.pruneReceipts.mockResolvedValue(undefined);
  mocks.weeklyReview.mockResolvedValue(undefined);
  mocks.relocate.mockResolvedValue({ movedIds: [], failures: 0, timedOut: false });
  mocks.catalog.mockResolvedValue({ total: 0, data: [] });
  vi.spyOn(console, 'info').mockImplementation(() => {});
  vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(async () => {
  await Promise.allSettled(mocks.waitUntil.mock.calls.map(([task]) => task));
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe('authenticated daily maintenance', () => {
  it.each([
    {},
    { 'user-agent': 'vercel-cron/1.0', 'x-vercel-cron-schedule': '0 10 * * *' },
    { 'x-vercel-cron': '1' },
    { authorization: 'Bearer wrong-secret' },
  ])('rejects maintenance without the exact configured bearer token: %j', async headers => {
    const res = await call({ headers });
    expect(res.statusCode).toBe(401);
    expect(res.headers['Cache-Control']).toBe('no-store');
    expect(mocks.purge).not.toHaveBeenCalled();
    expect(mocks.catalog).not.toHaveBeenCalled();
    expect(mocks.flyers).not.toHaveBeenCalled();
    expect(mocks.relocate).not.toHaveBeenCalled();
  });

  it('refreshes the public catalog and only the updated detail pages after relocating photos', async () => {
    vi.stubEnv('VERCEL', '1');
    mocks.relocate.mockResolvedValueOnce({ movedIds: ['one'], failures: 0, timedOut: false });
    expect((await call({ headers: { authorization } })).statusCode).toBe(200);
    await mocks.waitUntil.mock.calls[0][0];
    expect(mocks.invalidate).toHaveBeenCalledExactlyOnceWith(['public-catalog', 'public-config', 'public-auto-one']);
  });

  it('fails closed when the deployment has no CRON_SECRET', async () => {
    vi.stubEnv('CRON_SECRET', '');
    const res = await call({ headers: { authorization: 'Bearer undefined' } });
    expect(res.statusCode).toBe(401);
    expect(mocks.purge).not.toHaveBeenCalled();
  });

  it('runs the thirty-day purge with the actual Vercel headers and never returns cached catalog data', async () => {
    const res = await call({
      headers: { authorization, 'user-agent': 'vercel-cron/1.0', 'x-vercel-cron-schedule': '0 10 * * *' },
      query: { action: 'maintenance', retentionDays: '0' },
    });
    expect(res.statusCode).toBe(200);
    expect(res.body).toEqual({ ok: true, purged: 3 });
    expect(res.headers['Cache-Control']).toBe('no-store');
    expect(res.headers['Vercel-CDN-Cache-Control']).toBe('no-store');
    expect(mocks.purge).toHaveBeenCalledExactlyOnceWith(30);
    expect(mocks.catalog).not.toHaveBeenCalled();
    expect(mocks.flyers).toHaveBeenCalledExactlyOnceWith(10);
    expect(mocks.pruneUsage).toHaveBeenCalledOnce();
    expect(mocks.pruneReceipts).toHaveBeenCalledOnce();
    expect(mocks.weeklyReview).toHaveBeenCalledOnce();
    expect(mocks.waitUntil).toHaveBeenCalledOnce();
  });

  it('does not purge on a HEAD request even when it has a valid token', async () => {
    const res = await call({ method: 'HEAD', headers: { authorization } });
    expect(res.statusCode).toBe(405);
    expect(mocks.purge).not.toHaveBeenCalled();
  });

  it('does not hold the completed purge response open for unrelated flyer processing', async () => {
    const { promise, resolve: finish } = Promise.withResolvers<{ processed: number }>();
    mocks.flyers.mockReturnValue(promise);
    const res = await call({ headers: { authorization } });
    expect(res.body).toEqual({ ok: true, purged: 3 });
    expect(mocks.waitUntil).toHaveBeenCalledOnce();
    finish({ processed: 0 });
    await mocks.waitUntil.mock.calls[0][0];
  });

  it('logs a background flyer failure without changing a successful purge result', async () => {
    mocks.flyers.mockRejectedValueOnce(new Error('Vision unavailable'));
    const res = await call({ headers: { authorization } });
    expect(res.statusCode).toBe(200);
    await mocks.waitUntil.mock.calls[0][0];
    expect(console.error).toHaveBeenCalledWith('[maintenance] No se completó el análisis de flyers:', 'Vision unavailable');
  });

  it('keeps the weekly review alive when usage retention fails', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { promise, resolve } = Promise.withResolvers<void>();
    mocks.pruneUsage.mockRejectedValueOnce(new Error('Retención temporalmente no disponible'));
    mocks.weeklyReview.mockReturnValueOnce(promise);
    const res = await call({ headers: { authorization } });
    expect(res.statusCode).toBe(200);
    expect(warn).not.toHaveBeenCalled();
    resolve();
    await mocks.waitUntil.mock.calls[0][0];
    expect(warn).toHaveBeenCalledOnce();
  });

  it('returns an error if the SQL purge fails and never claims completion', async () => {
    mocks.purge.mockRejectedValueOnce(new Error('Database unavailable'));
    const res = await call({ headers: { authorization } });
    expect(res.statusCode).toBe(500);
    expect(res.body).toEqual({ error: 'Error interno del servidor.' });
    expect(mocks.flyers).not.toHaveBeenCalled();
  });

  it('keeps ordinary catalog validation and CDN caching independent of cron headers', async () => {
    const headers = { authorization, 'user-agent': 'vercel-cron/1.0', 'x-vercel-cron': '1' };
    const res = await call({ query: {}, headers });
    expect(res.statusCode).toBe(200);
    expect(res.headers['Cache-Control']).toBe('public, max-age=0, s-maxage=120, stale-while-revalidate=86400');
    expect(mocks.catalog).toHaveBeenCalledOnce();
    expect(mocks.purge).not.toHaveBeenCalled();
    const invalid = await call({ query: { page: 'invalid' }, headers });
    expect(invalid.statusCode).toBe(400);
    expect(mocks.catalog).toHaveBeenCalledOnce();
  });
});
