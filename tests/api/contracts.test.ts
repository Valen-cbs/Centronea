import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SignJWT } from 'jose';
const { sql, storage, background, invalidate } = vi.hoisted(() => ({
  sql: Object.assign(vi.fn(), { unsafe: vi.fn((fragment: string) => fragment) }), storage: vi.fn(), background: vi.fn(), invalidate: vi.fn(),
}));
vi.mock('@vercel/functions', () => ({ waitUntil: background, invalidateByTag: invalidate }));
vi.mock('../../api/_services/flyerAnalysisService.js', () => ({ scanCarForFinancing: vi.fn().mockResolvedValue(undefined), processPendingFlyerJobs: vi.fn().mockResolvedValue(undefined) }));
vi.mock('../../api/_lib/db.js', () => ({ getSql: () => sql }));
vi.mock('../../api/_services/storageService.js', () => ({ deleteImagesFromR2: storage, uploadImage: vi.fn() }));
import autos from '../../api/autos.js';
import detail from '../../api/autos/[id].js';
import config from '../../api/config.js';
import transcribe from '../../api/transcribe.js';
import { apiHandler } from '../../api/_lib/apiHandler.js';
import type { ApiRequest, ApiRoute } from '../../api/_lib/apiHandler.ts';
import { createApiResponse, invokeApiRoute } from '../helpers/http.ts';
import { resetDataCacheForTests } from '../../api/_lib/dataCache.js';
import { adminOperationId } from '../../src/lib/adminOperationId.js';
import { getAgentInventorySnapshot, getSitemapCars, getCarSummariesByIds } from '../../api/_repositories/autosRepository.js';

const id = '00000000-0000-4000-8000-000000000001';
const car = { marca: 'Ford', modelo: 'Ranger', anio: 2023, kilometros: 100, precio: 10000, precio_ars: null,
  estado: 'Usado', fotos: ['https://photos.example/autos/one.webp'] };
let token: string;
type JsonBody = Record<string, unknown> & { data?: unknown[] };
type CallOptions = Partial<ApiRequest> & { auth?: boolean };
type RouteCase = [ApiRoute, CallOptions];
function call(handler: ApiRoute, { method = 'GET', query = {}, body, auth = false, headers = {} }: CallOptions = {}) {
  return invokeApiRoute(handler,
    { method, query, body, headers: { ...(auth ? { authorization: `Bearer ${token}` } : {}), ...headers } },
    createApiResponse<JsonBody>());
}
beforeEach(async () => {
  vi.stubEnv('CRON_SECRET', 'test-cron-secret-at-least-sixteen-characters');
  background.mockClear();
  invalidate.mockReset().mockResolvedValue(undefined);
  resetDataCacheForTests();
  sql.mockReset(); sql.unsafe.mockClear(); storage.mockReset().mockResolvedValue(undefined);
  process.env.ADMIN_JWT_SECRET = 'test-secret-at-least-thirty-two-characters';
  token = await new SignJWT({ username: 'admin' }).setProtectedHeader({ alg: 'HS256' })
    .setIssuer('centronea').setAudience('centronea-admin').setSubject('admin').setIssuedAt().setExpirationTime('1h')
    .sign(new TextEncoder().encode(process.env.ADMIN_JWT_SECRET));
});
afterEach(async () => {
  await Promise.allSettled(background.mock.calls.map(([task]) => task));
  vi.unstubAllEnvs();
});

it('accepts binary dictation with the same authentication and media limits as the JSON route', async () => {
  const headers = {
    'content-type': 'application/octet-stream',
    'x-transcription-mime-type': 'audio/mp4',
    'x-transcription-context': 'admin',
    'x-transcription-vocabulary': encodeURIComponent('Coupé'),
  };
  const req = { method: 'POST', headers, body: Buffer.alloc(28, 100) };
  expect((await call(transcribe, req)).statusCode).toBe(401);
  const result = await call(transcribe, { ...req, auth: true });
  expect(result.statusCode).toBe(200);
  expect(result.body).toEqual({ text: '' });
  expect(result.headers['Server-Timing']).toMatch(/transcribe;dur=\d+, audio-input;dur=\d+/);
  expect((await call(transcribe, { ...req, auth: true, body: Buffer.alloc(3 * 1024 * 1024 + 1) })).statusCode).toBe(413);
  expect((await call(transcribe, { ...req, auth: true, headers: {
    ...headers, 'x-transcription-vocabulary': '%broken',
  } })).statusCode).toBe(400);
  expect((await call(transcribe, { method: 'POST', body: { audio: 'AAAA', mimeType: 'audio/mp4' } })).body)
    .toEqual({ text: '' });
  expect(sql).not.toHaveBeenCalled();
});

describe('HTTP contracts through services and repository', () => {
  it('keeps AI configuration private and prevents public audio from using the admin workflow', async () => {
    for (const view of ['ai-models', 'ai-policy', 'ai-usage', 'ai-report']) {
      expect((await call(config, { query: { scope: 'admin', view } })).statusCode).toBe(401);
    }
    expect((await call(config, { method: 'POST', body: { action: 'run-catalog-review' } })).statusCode).toBe(401);
    expect((await call(transcribe, { method: 'POST', body: { audio: 'AAAA', context: 'admin' } })).statusCode).toBe(401);
    expect(sql).not.toHaveBeenCalled();
    sql.mockResolvedValueOnce([]);
    const result = await call(config, { query: { scope: 'admin', view: 'ai-policy' }, auth: true });
    expect(result.headers['Cache-Control']).toBe('private, no-store');
    expect(result.body).toMatchObject({ revision: 0, canRestore: false });
  });
  it('saves a crop atomically without rewriting the car and preserves its previous version', async () => {
    const body = { index: 1, originalUrl: car.fotos[0], url: 'https://photos.example/autos/cropped.webp' };
    const query = { id, action: 'update-photo' };
    expect((await call(detail, { method: 'POST', query, body })).statusCode).toBe(401);
    for (const invalid of [{ ...body, index: -1 }, { ...body, url: 'javascript:alert(1)' }, { ...body, precio: 1 }]) {
      expect((await call(detail, { method: 'POST', query, body: invalid, auth: true })).statusCode).toBe(400);
    }
    expect(sql).not.toHaveBeenCalled();
    sql.mockResolvedValueOnce([{ id, fotos: ['cover', body.url] }]).mockResolvedValueOnce([{ valor: '42' }]);
    vi.stubEnv('VERCEL', '1');
    const result = await call(detail, { method: 'POST', query, body, auth: true });
    expect(result.statusCode).toBe(200);
    expect(invalidate).toHaveBeenCalledExactlyOnceWith(['public-catalog', 'public-config', 'public-auto-' + id]);
    expect(result.body).toMatchObject({ ok: true, fotos: ['cover', body.url] });
    const statement = sql.mock.calls[0][0].join(' ');
    expect(statement).toContain('UPDATE autos SET fotos[');
    expect(statement).toContain('AND fotos[');
    expect(statement).toContain('jsonb_build_array');
    expect(statement).not.toMatch(/precio\s*=|marca\s*=|propietario\s*=/);
    expect(storage).not.toHaveBeenCalled();
    sql.mockResolvedValueOnce([]).mockResolvedValueOnce([{ id }]);
    expect((await call(detail, { method: 'POST', query, body, auth: true })).statusCode).toBe(409);
  });
  it('protects the full unassigned queue and excludes it from shared caching', async () => {
    expect((await call(autos, { query: { action: 'unassigned' } })).statusCode).toBe(401);
    expect(sql).not.toHaveBeenCalled();
    const pending = Array.from({ length: 65 }, (_, index) => ({ id: String(index), marca: 'Ford' }));
    sql.mockResolvedValueOnce([{ data: pending, version: '16' }]);
    const result = await call(autos, { query: { action: 'unassigned' }, auth: true });
    expect(result.body.data).toHaveLength(65);
    expect(result.body.version).toBe('16');
    expect(result.headers['Cache-Control']).toBe('private, no-store');
    expect(result.headers['Vercel-CDN-Cache-Control']).toBe('no-store');
    expect(result.headers['Server-Timing']).toMatch(/^owner-queue-read;dur=\d+$/);
    const query = sql.mock.calls[0][0].join(' ');
    expect(query).toContain('propietario IS NULL');
    expect(query).not.toContain('deleted_at IS NULL');
    expect(query).not.toContain('LIMIT');
    expect(query).toContain("CASE WHEN deleted_at IS NOT NULL THEN 2 WHEN sold_at IS NOT NULL OR estado = 'Vendido' THEN 1 ELSE 0 END AS section");
    expect(query).toContain('ORDER BY section ASC, effective_price DESC NULLS LAST, id ASC');
    expect(query).toContain("clave = 'catalog_version'");
    expect(query).toContain('COALESCE(precio_ars, precio *');
    expect(query).toContain("clave = 'usd_to_ars_rate'");
    expect(query).toContain('DESC NULLS LAST');
  });
  it('validates owner-only writes and requires administrator authentication', async () => {
    const query = { id, action: 'assign-owner' };
    expect((await call(detail, { method: 'POST', query, body: { propietario: 'Miguel' } })).statusCode).toBe(401);
    for (const body of [{ propietario: '' }, { propietario: 'Otra entidad', propietario_entidad: '  ' }, { propietario: 'Miguel', marca: 'changed' }]) {
      expect((await call(detail, { method: 'POST', query, body, auth: true })).statusCode).toBe(400);
    }
    expect(sql).not.toHaveBeenCalled();
  });
  it('assigns only the owner without touching photos, prices or financing', async () => {
    sql.mockResolvedValueOnce([{ id, propietario: 'Otra entidad', propietario_entidad: 'Agencia Sur' }])
      .mockResolvedValueOnce([{ valor: '42' }]);
    const result = await call(detail, { method: 'POST', query: { id, action: 'assign-owner' },
      body: { propietario: 'Otra entidad', propietario_entidad: '  Agencia Sur  ' }, auth: true });
    expect(result.statusCode).toBe(200);
    expect(result.body).toMatchObject({ ok: true, id, propietario: 'Otra entidad', propietario_entidad: 'Agencia Sur' });
    const query = sql.mock.calls[0][0].join(' ');
    expect(query).toContain('propietario IS NULL');
    expect(query).not.toMatch(/fotos\s*=|precio\s*=|financiacion_detalle\s*=/);
    expect(sql.mock.calls[0]).toContain('Agencia Sur');
    expect(storage).not.toHaveBeenCalled();
    expect(background).not.toHaveBeenCalled();
  });
  it('does not overwrite an owner assigned by another administrator and reports deleted cars', async () => {
    sql.mockResolvedValueOnce([]).mockResolvedValueOnce([{ id, propietario: 'Caruso' }]);
    const request = { method: 'POST', query: { id, action: 'assign-owner' }, body: { propietario: 'Miguel' }, auth: true };
    expect((await call(detail, request)).statusCode).toBe(409);
    sql.mockResolvedValueOnce([]).mockResolvedValueOnce([]);
    expect((await call(detail, request)).statusCode).toBe(404);
  });
  it('requires auth for administrative listing and all writes before querying DB', async () => {
    expect((await call(autos, { query: { photos: 'all' } })).statusCode).toBe(401);
    expect((await call(autos, { query: { inventory: 'all' } })).statusCode).toBe(401);
    expect((await call(autos, { method: 'POST', body: car })).statusCode).toBe(401);
    expect(sql).not.toHaveBeenCalled();
  });
  it('reads the three administrative sections together with one SQL statement and never caches them publicly', async () => {
    const rows = [{ ...car, id, propietario: 'Miguel' },
      { ...car, id: 'sold', sold_at: '2026-11-01' },
      { ...car, id: 'trash', deleted_at: '2026-11-02' }];
    sql.mockResolvedValueOnce([{ data: rows, total: 3, version: '42', exchangeRate: '1500' }]);
    const result = await call(autos, { query: { inventory: 'all', photos: 'all', pageSize: '100' }, auth: true });
    expect(result.statusCode).toBe(200);
    expect(result.body.data).toEqual(rows);
    expect(result.headers['Cache-Control']).toContain('no-store');
    expect(result.headers['Vercel-CDN-Cache-Control']).toBe('no-store');
    expect(sql).toHaveBeenCalledOnce();
    expect(sql.unsafe).toHaveBeenCalledWith('TRUE');
  });
  it('returns only public configuration and authenticates private reads', async () => {
    sql.mockResolvedValue([{ clave: 'usd_to_ars_rate', valor: '1500' }, { clave: 'agent_business_guide', valor: 'private' }]);
    const publicResult = await call(config);
    expect(publicResult.body).toEqual({ usd_to_ars_rate: '1500' });
    expect(publicResult.headers['Cache-Control']).toBe('public, max-age=0, s-maxage=60, stale-while-revalidate=86400');
    expect(publicResult.headers['Vercel-Cache-Tag']).toBe('public-config');
    expect((await call(config, { query: { scope: 'admin' } })).statusCode).toBe(401);
    expect((await call(config, { query: { scope: 'admin' }, auth: true })).body.agent_business_guide).toBe('private');
  });
  it('reads the exchange rate and revision together without exposing private config', async () => {
    const query = { scope: 'admin', view: 'exchange-rate' };
    expect((await call(config, { query })).statusCode).toBe(401);
    sql.mockResolvedValueOnce([{ clave: 'usd_to_ars_rate', valor: '1500', revision: '2' },
      { clave: 'catalog_version', valor: '20' }, { clave: 'agent_business_guide', valor: 'private' }]);
    const result = await call(config, { query, auth: true });
    expect(result.headers['Cache-Control']).toBe('private, no-store');
    expect(result.body).toEqual({ value: '1500', revision: '2', version: '20' });
  });
  it('requires an expected revision before writing a new queued quote', async () => {
    const result = await call(config, { method: 'PUT', auth: true,
      body: { clave: 'usd_to_ars_rate', valor: '1600' }, headers: { 'x-admin-operation': adminOperationId() } });
    expect(result.statusCode).toBe(400);
    expect(result.body.error).toBe('Falta verificar la revisión de la cotización.');
    expect(sql).not.toHaveBeenCalled();
  });
  it('revalidates the public stock and configuration after a confirmed quote edit', async () => {
    vi.stubEnv('VERCEL', '1');
    sql.mockResolvedValueOnce([]).mockResolvedValueOnce([{ version: '21' }]);
    const result = await call(config, { method: 'PUT', auth: true, body: { clave: 'usd_to_ars_rate', valor: '1600' } });
    expect(result.statusCode).toBe(200);
    expect(invalidate).toHaveBeenCalledExactlyOnceWith(['public-config', 'public-catalog']);
  });
  it.each([
    { clave: 'centronea_carousel_config', valor: '{"initialCars":[],"cycleOverride":2}' },
    { clave: 'whatsapp_phone', valor: '5493624123456' },
  ])('invalidates the public configuration after saving $clave', async body => {
    vi.stubEnv('VERCEL', '1');
    sql.mockResolvedValueOnce([]);
    const result = await call(config, { method: 'PUT', auth: true, body });
    expect(result.statusCode).toBe(200);
    expect(invalidate).toHaveBeenCalledExactlyOnceWith(['public-config']);
  });

  it('rereads the public config in a warm Vercel instance', async () => {
    vi.stubEnv('VERCEL', '1');
    sql.mockResolvedValueOnce([{ clave: 'usd_to_ars_rate', valor: '1500' }])
      .mockResolvedValueOnce([{ clave: 'usd_to_ars_rate', valor: '1600' }]);
    expect((await call(config)).body.usd_to_ars_rate).toBe('1500');
    expect((await call(config)).body.usd_to_ars_rate).toBe('1600');
    expect(sql).toHaveBeenCalledTimes(2);
  });

  it('rejects malformed UUIDs before SQL and missing records with 404', async () => {
    expect((await call(detail, { query: { id: 'invalid' } })).statusCode).toBe(400);
    expect(sql).not.toHaveBeenCalled();
    sql.mockResolvedValue([]);
    expect((await call(detail, { query: { id } })).statusCode).toBe(404);
    expect((await call(detail, { query: { id, fotosOnly: '1' } })).statusCode).toBe(404);
    expect((await call(detail, { method: 'PUT', query: { id }, body: car, auth: true })).statusCode).toBe(404);
    expect((await call(detail, { method: 'DELETE', query: { id }, auth: true })).statusCode).toBe(404);
    expect(storage).not.toHaveBeenCalled();
  });
  it('enforces price and photo rules even when the client is bypassed', async () => {
    for (const body of [{ ...car, precio: null }, { ...car, fotos: ['javascript:alert(1)'] }, { ...car, estado: 'anything' }]) {
      expect((await call(autos, { method: 'POST', auth: true, body })).statusCode).toBe(400);
    }
    expect(sql).not.toHaveBeenCalled();
  });
  it('allocates a vehicle UUID for an authenticated upload without writing inventory', async () => {
    const request = { method: 'POST', query: { action: 'allocate-id' } };
    expect((await call(autos, request)).statusCode).toBe(401);
    const result = await call(autos, { ...request, auth: true });
    expect(result.statusCode).toBe(200);
    expect(result.body.id).toMatch(/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/);
    expect(sql).not.toHaveBeenCalled();
  });
  it.each([
    { handler: autos, request: { method: 'POST', headers: { 'idempotency-key': id } }, status: 201, write: 'INSERT INTO autos' },
    { handler: detail, request: { method: 'PUT', query: { id }, headers: { 'x-vehicle-revision': 'old' } }, status: 200, write: 'UPDATE autos' },
  ])('measures vehicle writes and their follow-up revision using the same two SQL calls ($status)', async ({ handler, request, status, write }) => {
    sql.mockResolvedValueOnce([{ id }]).mockResolvedValueOnce([{ version: '42' }]);
    const reply = await call(handler, { ...request, body: car, auth: true });
    expect(reply.statusCode).toBe(status);
    expect(reply.body).toMatchObject({ ok: true, version: '42' });
    expect(reply.headers['Server-Timing']).toMatch(/^vehicle-save;dur=\d+, vehicle-write;dur=\d+, catalog-revision;dur=\d+$/);
    expect(sql).toHaveBeenCalledTimes(2);
    expect(sql.mock.calls[0][0].join(' ')).toContain(write);
    expect(sql.mock.calls[1][0].join(' ')).toContain("clave = 'catalog_version'");
  });

  it('keeps write and auxiliary revision failures distinct when recording timings', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      const request = { method: 'PUT', query: { id }, body: car, auth: true };
      sql.mockRejectedValueOnce(new Error('Write failed'));
      const failed = await call(detail, request);
      expect(failed.statusCode).toBe(500);
      expect(failed.headers['Server-Timing']).toMatch(/^vehicle-save;dur=\d+, vehicle-write;dur=\d+$/);
      expect(sql).toHaveBeenCalledOnce();

      sql.mockResolvedValueOnce([{ id }]).mockRejectedValueOnce(new Error('Revision read failed'));
      const saved = await call(detail, request);
      expect(saved.statusCode).toBe(200);
      expect(saved.body).toMatchObject({ ok: true, version: null });
      expect(saved.headers['Server-Timing']).toContain('catalog-revision;dur=');
      expect(sql).toHaveBeenCalledTimes(3);
    } finally {
      log.mockRestore();
    }
  });
  it('soft-deletes without deleting media and makes repeated DELETE safe', async () => {
    sql.mockResolvedValueOnce([{ id }]).mockResolvedValueOnce([]);
    const first = await call(detail, { method: 'DELETE', query: { id }, auth: true });
    expect(first.statusCode).toBe(200);
    expect(first.body).toMatchObject({ ok: true, cleanupPending: false, softDeleted: true });
    expect(sql.mock.calls[0][0].join(' ')).toContain('UPDATE autos SET deleted_at');
    expect(sql.mock.calls[0][0].join(' ')).toContain('deleted_at IS NULL');
    expect(storage).not.toHaveBeenCalled();

    sql.mockClear();
    sql.mockResolvedValueOnce([]).mockResolvedValueOnce([{ id }]).mockResolvedValueOnce([]);
    const repeated = await call(detail, { method: 'DELETE', query: { id }, auth: true });
    expect(repeated.statusCode).toBe(200);
    expect(repeated.body).toMatchObject({ ok: true, cleanupPending: false, softDeleted: true });
    expect(sql.mock.calls.map(call => call[0].join(' ')).join(' ')).not.toContain('DELETE FROM autos');
    expect(storage).not.toHaveBeenCalled();
  });
  it('queues removed images without deleting objects that may still appear in the catalog', async () => {
    sql.mockResolvedValueOnce([{ id, cleanup_urls: car.fotos, cleanup_job_id: 8 }]).mockResolvedValueOnce([]);
    await call(detail, { method: 'PUT', query: { id }, body: car, auth: true });
    await Promise.all(background.mock.calls.map(([task]) => task));
    expect(storage).not.toHaveBeenCalled();
    const updateSql = sql.mock.calls[0][0].join(' ');
    expect(updateSql).toContain('EXCEPT SELECT unnest(previous.fotos) AS url FROM previous');
    expect(updateSql).toContain("now() + interval '49 hours'");
  });
  it('does not expose internal errors, advertises allowed methods', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const handler = apiHandler(() => { throw new Error('password=secret SQL syntax'); });
    const result = await call(handler);
    expect(result.statusCode).toBe(500);
    expect(result.body.error).toBe('Error interno del servidor.');
    const unsupported = await call(autos, { method: 'PATCH' });
    expect(unsupported.statusCode).toBe(405);
    expect(unsupported.headers.Allow).toBe('GET, POST');
    log.mockRestore();
  });
  it('maps PostgreSQL database errors to informative client errors without exposing internals', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});

    // FK error
    const fkHandler = apiHandler(() => {
      throw Object.assign(new Error('FK violation internal details'), { code: '23503' });
    });
    const fkRes = await call(fkHandler);
    expect(fkRes.statusCode).toBe(409);
    expect(fkRes.body.error).toContain('un recurso relacionado no existe');

    // Unique violation error
    const uniqueHandler = apiHandler(() => {
      throw Object.assign(new Error('Unique violation internal'), { code: '23505' });
    });
    const uniqueRes = await call(uniqueHandler);
    expect(uniqueRes.statusCode).toBe(409);
    expect(uniqueRes.body.error).toContain('Ya existe un registro con esos datos');

    // Not null violation error
    const notNullHandler = apiHandler(() => {
      throw Object.assign(new Error('Not null violation'), { code: '23502', column: 'marca' });
    });
    const notNullRes = await call(notNullHandler);
    expect(notNullRes.statusCode).toBe(400);
    expect(notNullRes.body.error).toBe('Falta un dato obligatorio (marca).');

    // Connection error
    const connHandler = apiHandler(() => {
      throw Object.assign(new Error('Connection refused'), { code: '08006' });
    });
    const connRes = await call(connHandler);
    expect(connRes.statusCode).toBe(503);
    expect(connRes.body.error).toContain('base de datos no está disponible');

    log.mockRestore();
  });
  it('reads data, revision and price conversion in one SQL snapshot and ignores client rate', async () => {
    sql.mockResolvedValueOnce([{ total: 1, data: [car], version: '20', exchangeRate: '1500' }])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([{ version: '21' }])
      .mockResolvedValueOnce([{ total: 0, data: [], version: '21', exchangeRate: '1600' }]);
    const first = await call(autos, { query: { rate: '1' } });
    expect(first.body).toMatchObject({ total: 1, version: '20', exchangeRate: 1500 });
    expect(sql).toHaveBeenCalledOnce();
    const catalogSql = sql.mock.calls[0][0].join(' ');
    expect(catalogSql).toContain('FROM configuracion');
    expect(catalogSql).toContain('FROM autos CROSS JOIN catalog_state');
    expect(catalogSql).toContain('precio * catalog_state.exchange_rate');
    expect(sql.mock.calls[0].slice(1)).not.toContain('1');
    expect(first.headers['Cache-Control']).toBe('no-store');
    const canonical = await call(autos, { method: 'HEAD' });
    expect(canonical.statusCode).toBe(200);
    expect(canonical.headers['Cache-Control']).toBe('public, max-age=0, s-maxage=120, stale-while-revalidate=86400');
    expect((await call(config, { method: 'PUT', auth: true,
      body: { clave: 'usd_to_ars_rate', valor: '1600' } })).body).toEqual({ ok: true, version: '21' });
    const second = await call(autos);
    expect(second.body).toEqual({ total: 0, data: [], catalogData: [], version: '21', exchangeRate: 1600 });
    expect(sql).toHaveBeenCalledTimes(4);
  });
  it('serves active vehicle photos with Edge CDN cache headers', async () => {
    sql.mockResolvedValueOnce([{ fotos: car.fotos, revision: '2026-10-26 12:00:00+00', version: '21' }]);
    const result = await call(detail, { query: { id, fotosOnly: '1' } });
    expect(result.statusCode).toBe(200);
    expect(result.body).toEqual({ fotos: car.fotos, revision: '2026-10-26 12:00:00+00', version: '21' });
    expect(sql).toHaveBeenCalledOnce();
    expect(sql.mock.calls[0][0].join(' ')).toContain("WHERE clave = 'catalog_version'");
    expect(result.headers['Cache-Control']).toBe('public, max-age=0, s-maxage=300, stale-while-revalidate=86400');
    expect(sql.unsafe).toHaveBeenCalledWith("AND deleted_at IS NULL AND sold_at IS NULL AND (estado IS NULL OR estado <> 'Vendido')");
  });
  it('returns 404 for photos of a vehicle in the trash', async () => {
    sql.mockResolvedValueOnce([]);
    const result = await call(detail, { query: { id, fotosOnly: '1' } });
    expect(result.statusCode).toBe(404);
    expect(sql.unsafe).toHaveBeenCalledWith("AND deleted_at IS NULL AND sold_at IS NULL AND (estado IS NULL OR estado <> 'Vendido')");
  });
  it('never performs maintenance on the publicly cached catalog based on spoofable cron headers', async () => {
    sql.mockResolvedValueOnce([{ total: 0, data: [], version: '21', exchangeRate: '1500' }]);
    const result = await call(autos, { headers: { 'x-vercel-cron': '1', 'user-agent': 'vercel-cron/1.0' } });
    expect(result.statusCode).toBe(200);
    expect(result.headers['Cache-Control']).toBe('public, max-age=0, s-maxage=120, stale-while-revalidate=86400');
    expect(sql.mock.calls.map(([parts]) => parts.join(' ')).join(' ')).not.toContain('DELETE FROM autos');
    expect(background).not.toHaveBeenCalled();
  });

  it('purges only expired trash from an authenticated uncached maintenance request', async () => {
    sql.mockResolvedValueOnce([{ count: 2 }]).mockResolvedValueOnce([]).mockResolvedValueOnce([]);
    const result = await call(autos, {
      query: { action: 'maintenance' },
      headers: { authorization: `Bearer ${process.env.CRON_SECRET}`, 'user-agent': 'vercel-cron/1.0' },
    });
    expect(result.statusCode).toBe(200);
    expect(result.body).toEqual({ ok: true, purged: 2 });
    expect(result.headers['Cache-Control']).toBe('no-store');
    expect(result.headers['Vercel-CDN-Cache-Control']).toBe('no-store');
    const statement = sql.mock.calls[0][0].join(' ');
    expect(statement).toContain('WHERE deleted_at IS NOT NULL');
    expect(statement).toContain('AND deleted_at < NOW()');
    expect(statement).not.toContain('sold_at');
    expect(statement).not.toContain('updated_at');
    expect(sql.mock.calls[0].slice(1)).toEqual([30]);
    expect(background).toHaveBeenCalledTimes(2);
  });

  it('allows restoring a vehicle from trash with authentication', async () => {
    sql.mockResolvedValueOnce([{ id }]);
    const unauth = await call(detail, { method: 'POST', query: { id, action: 'restore' } });
    expect(unauth.statusCode).toBe(401);

    const result = await call(detail, { method: 'POST', query: { id, action: 'restore' }, auth: true });
    expect(result.statusCode).toBe(200);
    expect(result.body).toMatchObject({ ok: true, id });
  });

  it('allows emptying the trash with authentication', async () => {
    sql.mockResolvedValueOnce([{ count: 3 }]);
    const unauth = await call(autos, { method: 'POST', query: { action: 'empty-trash' } });
    expect(unauth.statusCode).toBe(401);

    const result = await call(autos, { method: 'POST', query: { action: 'empty-trash' }, auth: true });
    expect(result.statusCode).toBe(200);
    expect(result.body).toMatchObject({ ok: true, count: 3 });
  });

  it('allows purging expired vehicles with authentication', async () => {
    sql.mockResolvedValueOnce([{ count: 2 }]);
    const result = await call(autos, { method: 'POST', query: { action: 'purge-expired' }, auth: true });
    expect(result.statusCode).toBe(200);
    expect(result.body).toEqual({ ok: true, purged: 2 });
  });

  it('returns 404 on vehicle detail if vehicle has been soft-deleted', async () => {
    sql.mockResolvedValueOnce([{ ...car, id, deleted_at: '2026-09-01T00:00:00Z' }]);
    const result = await call(detail, { query: { id } });
    expect(result.statusCode).toBe(404);
  });
});

it('resolves carousel selections from current rows and drops deleted selections', async () => {
  const removed = '00000000-0000-4000-8000-000000000002';
  sql.mockResolvedValueOnce([{ clave: 'centronea_carousel_config', valor: JSON.stringify({ initialCars: [{id,precio:1},{id:removed,precio:2}] }) }])
    .mockResolvedValueOnce([{ version: null, cars: [{ ...car, id, precio: 30000 }] }]);
  const result = await call(config);
  const serialized = result.body.centronea_carousel_config;
  if (typeof serialized !== 'string') throw new Error('El carrusel debe enviarse como JSON serializado');
  const carousel = JSON.parse(serialized);
  expect(carousel.initialCars).toHaveLength(1);
  expect(carousel.initialCars[0].precio).toBe(30000);
});

describe('sold vehicles and archive transitions', () => {
  const soldAt = '2026-10-09T12:00:00.000Z';

  it.each([
    [{ photos: 'all', sortBy: 'created_desc' }, 'fecha_agregacion DESC NULLS LAST, id DESC'],
    [{ photos: 'all', sortBy: 'created_asc' }, 'fecha_agregacion ASC NULLS LAST, id ASC'],
    [{ photos: 'all', sortBy: 'published_asc' }, 'COALESCE(updated_at, fecha_agregacion) ASC NULLS LAST, id ASC'],
    [{ photos: 'all', sortBy: 'published_desc' }, 'COALESCE(updated_at, fecha_agregacion) DESC NULLS LAST, id DESC'],
    [{ sold: 'only', sortBy: 'created_desc' }, 'fecha_agregacion DESC NULLS LAST, id DESC'],
    [{ sold: 'only', sortBy: 'published_asc' }, 'COALESCE(updated_at, fecha_agregacion) ASC NULLS LAST, id ASC'],
    [{ sold: 'only', sortBy: 'year_desc' }, 'sold_at DESC NULLS LAST, id DESC'],
    [{ trash: 'only', sortBy: 'published_desc' }, 'COALESCE(updated_at, fecha_agregacion) DESC NULLS LAST, id DESC'],
    [{ trash: 'only', sortBy: 'created_asc' }, 'fecha_agregacion ASC NULLS LAST, id ASC'],
    [{ trash: 'only', sortBy: 'year_desc' }, 'deleted_at DESC, id DESC'],
  ])('orders the full inventory and its page consistently for %j', async (query, order) => {
    sql.mockResolvedValueOnce([{ total: 0, data: [] }]);
    const result = await call(autos, { query: { ...query, page: '2' }, auth: true });
    expect(result.statusCode).toBe(200);
    expect(result.headers['Cache-Control']).toContain('no-store');
    // El mismo criterio se aplica antes de LIMIT/OFFSET y al agregar las filas JSON.
    expect(sql.unsafe.mock.calls.filter(([value]) => value === order)).toHaveLength(2);
    const statement = sql.mock.calls[0][0].join(' ');
    expect(statement).toContain('fotos_total, fecha_agregacion, updated_at');
    expect(statement).toContain("ELSE ARRAY['fecha_agregacion', 'updated_at'] END");
  });

  it('requires authentication for sold lists and all section changes', async () => {
    expect((await call(autos, { query: { sold: 'only' } })).statusCode).toBe(401);
    for (const action of ['sell', 'unsell', 'permanent-delete']) {
      expect((await call(detail, { method: 'POST', query: { id, action } })).statusCode).toBe(401);
    }
    expect(sql).not.toHaveBeenCalled();
  });

  it('lists sold vehicles privately and rejects mixed archive filters', async () => {
    sql.mockResolvedValueOnce([{ total: 1, data: [{ ...car, id, sold_at: soldAt }] }]);
    const result = await call(autos, { query: { sold: 'only', sortBy: 'published_desc' }, auth: true });
    expect(result.body.total).toBe(1);
    expect(result.headers['Cache-Control']).toContain('no-store');
    expect(sql.unsafe).toHaveBeenCalledWith("deleted_at IS NULL AND (sold_at IS NOT NULL OR estado = 'Vendido')");
    expect((await call(autos, { query: { sold: 'only', trash: 'only' }, auth: true })).statusCode).toBe(400);
  });

  it('excludes sold records from public catalog rows and totals', async () => {
    sql.mockResolvedValueOnce([{ total: 0, data: [], version: '21', exchangeRate: '1500' }]);
    const result = await call(autos, { query: { sortBy: 'published_desc' } });
    expect(result.body).toEqual({ total: 0, data: [], version: '21', exchangeRate: 1500 });
    expect(sql.unsafe).toHaveBeenCalledWith("deleted_at IS NULL AND sold_at IS NULL AND (estado IS NULL OR estado <> 'Vendido')");
    expect(result.headers['Cache-Control']).toContain('stale-while-revalidate=86400');
  });

  it('marks sold without changing condition or removing photos, preserving the timestamp on retries', async () => {
    sql.mockResolvedValue([{ id, sold_at: soldAt }]);
    for (let attempt = 0; attempt < 2; attempt++) {
      const result = await call(detail, { method: 'POST', query: { id, action: 'sell' }, auth: true });
      expect(result.body).toMatchObject({ ok: true, id, sold_at: soldAt });
    }
    const statement = sql.mock.calls[0][0].join(' ');
    expect(statement).toContain("sold_at = CASE WHEN estado = 'Vendido' THEN sold_at ELSE COALESCE(sold_at, NOW()) END");
    expect(statement).toContain('AND deleted_at IS NULL');
    expect(statement).not.toMatch(/,\s*estado\s*=/);
    expect(statement).not.toContain('fotos =');
    expect(storage).not.toHaveBeenCalled();
  });

  it('unmarks sold without changing condition or deleting images', async () => {
    sql.mockResolvedValueOnce([{ id, sold_at: null }]);
    const result = await call(detail, { method: 'POST', query: { id, action: 'unsell' }, auth: true });
    expect(result.body).toMatchObject({ ok: true, sold_at: null });
    expect(sql.mock.calls[0][0].join(' ')).toContain('sold_at = NULL');
    expect(storage).not.toHaveBeenCalled();
  });

  it('requires an explicit condition when republication finds an old sale', async () => {
    const query = { id, action: 'unsell' };
    sql.mockResolvedValueOnce([]).mockResolvedValueOnce([{ ...car, id, estado: 'Vendido', sold_at: null }]);
    const missing = await call(detail, { method: 'POST', query, auth: true });
    expect(missing.statusCode).toBe(409);
    expect(missing.body.error).toContain('Elegí la condición');

    sql.mockResolvedValueOnce([{ id, sold_at: null }]);
    const republished = await call(detail, { method: 'POST', query, body: { estado: 'Reservado' }, auth: true });
    expect(republished.statusCode).toBe(200);
    expect(sql.mock.calls[2]).toContain('Reservado');
  });

  it.each(['sell', 'unsell'])('rejects %s while the vehicle is in trash', async (action) => {
    sql.mockResolvedValueOnce([]).mockResolvedValueOnce([{ ...car, id, deleted_at: soldAt }]);
    const result = await call(detail, { method: 'POST', query: { id, action }, auth: true });
    expect(result.statusCode).toBe(409);
    expect(storage).not.toHaveBeenCalled();
  });

  it('restores a sold vehicle to the sold archive and preserves its date', async () => {
    sql.mockResolvedValueOnce([{ id, sold_at: soldAt }]);
    const result = await call(detail, { method: 'POST', query: { id, action: 'restore' }, auth: true });
    expect(result.body).toMatchObject({ ok: true, id, sold_at: soldAt });
    expect(sql.mock.calls[0][0].join(' ')).not.toContain('sold_at =');
  });

  it('moves a sold vehicle to trash without resetting its sale timestamp', async () => {
    sql.mockResolvedValueOnce([{ id }]);
    await call(detail, { method: 'DELETE', query: { id }, auth: true });
    expect(sql.mock.calls[0][0].join(' ')).not.toContain('sold_at =');
    expect(storage).not.toHaveBeenCalled();
  });

  it('only permanently deletes a vehicle already in trash and processes durable photo cleanup', async () => {
    sql.mockResolvedValueOnce([{ id }]).mockResolvedValueOnce([])
      .mockResolvedValueOnce([{ id: 8, urls: car.fotos }]).mockResolvedValueOnce([]).mockResolvedValueOnce([]);
    const result = await call(detail, { method: 'POST', query: { id, action: 'permanent-delete' }, auth: true });
    expect(result.body).toMatchObject({ ok: true, id, cleanupPending: false });
    expect(sql.mock.calls[0][0].join(' ')).toContain('AND deleted_at IS NOT NULL');
    await Promise.all(background.mock.calls.map(([task]) => task));
    expect(storage).toHaveBeenCalledWith(car.fotos);
  });

  it('rejects permanent deletion of a sold vehicle outside trash', async () => {
    sql.mockResolvedValueOnce([]).mockResolvedValueOnce([{ ...car, id, sold_at: soldAt, deleted_at: null }]);
    expect((await call(detail, { method: 'POST', query: { id, action: 'permanent-delete' }, auth: true })).statusCode).toBe(409);
    expect(storage).not.toHaveBeenCalled();
  });

  it('hides sold detail publicly while allowing an authenticated administrator to read it', async () => {
    sql.mockResolvedValue([{ ...car, id, sold_at: soldAt }]);
    expect((await call(detail, { query: { id } })).statusCode).toBe(404);
    const admin = await call(detail, { query: { id }, auth: true });
    expect(admin.statusCode).toBe(200);
    expect(admin.headers['Cache-Control']).toContain('no-store');
    expect(admin.body.sold_at).toBe(soldAt);
  });

  it('does not reuse an authenticated photo response for a public request', async () => {
    sql.mockResolvedValueOnce([{ fotos: car.fotos }]).mockResolvedValueOnce([]);
    const admin = await call(detail, { query: { id, fotosOnly: '1' }, auth: true });
    expect(admin.body.fotos).toEqual(car.fotos);
    expect(admin.headers['Cache-Control']).toContain('no-store');
    expect((await call(detail, { query: { id, fotosOnly: '1' } })).statusCode).toBe(404);
  });

  it('rejects an invalid administrator credential before loading public vehicle details', async () => {
    const headers = { authorization: 'Bearer invalid-token' };
    for (const query of [{ id }, { id, fotosOnly: '1' }]) {
      const result = await call(detail, { query, headers });
      expect(result.statusCode).toBe(401);
      expect(result.headers['Vercel-CDN-Cache-Control']).toBe('no-store');
    }
    expect(sql).not.toHaveBeenCalled();
  });

  it('does not retain a negative origin lookup after the vehicle is published', async () => {
    sql.mockResolvedValueOnce([]).mockResolvedValueOnce([{ ...car, id, revision: '200', version: '200' }]);
    expect((await call(detail, { query: { id } })).statusCode).toBe(404);
    expect((await call(detail, { query: { id } })).body).toMatchObject({ id, revision: '200' });
    expect((await call(detail, { query: { id } })).statusCode).toBe(200);
    expect(sql).toHaveBeenCalledTimes(2);
  });

  it.each(['false', '0'])('interprets fotosOnly=%s as a detail read', async fotosOnly => {
    sql.mockResolvedValueOnce([{ ...car, id }]);
    const detailRead = await call(detail, { query: { id, fotosOnly } });
    expect(detailRead.body).toMatchObject({ id, marca: car.marca });
    expect(detailRead.headers['Cache-Control']).toContain('s-maxage=60');
  });

  it('keeps the photos alias and rejects invalid commands before touching the vehicle', async () => {
    sql.mockResolvedValueOnce([{ fotos: car.fotos }]);
    const photos = await call(detail, { query: { id, action: 'fotos' } });
    expect(photos.body.fotos).toEqual(car.fotos);
    expect(photos.headers['Cache-Control']).toContain('s-maxage=300');
    sql.mockClear();
    for (const method of ['POST', 'PUT', 'DELETE']) {
      const invalid = await call(detail, { method, query: { id, action: 'typo' }, body: car, auth: true });
      expect(invalid.statusCode).toBe(400);
      expect(invalid.headers['Vercel-CDN-Cache-Control']).toBe('no-store');
    }
    expect(sql).not.toHaveBeenCalled();
  });

  it('excludes sold vehicles from agent inventory, sitemap and manual carousel selections', async () => {
    sql.mockResolvedValue([]);
    await getAgentInventorySnapshot();
    await getSitemapCars();
    await getCarSummariesByIds([id]);
    for (const query of sql.mock.calls) expect(query[0].join(' ')).toContain('sold_at IS NULL');
  });

  it('rejects the old sold condition in ordinary form writes', async () => {
    const result = await call(autos, { method: 'POST', body: { ...car, estado: 'Vendido' }, auth: true });
    expect(result.statusCode).toBe(400);
    expect(sql).not.toHaveBeenCalled();
  });
});

it('omite fechas internas de catálogo y detalle públicos y las conserva para admin', async () => {
  const internalCar = { ...car, id, sold_at: null, deleted_at: null };
  sql.mockResolvedValueOnce([{ data: [internalCar], total: 1, version: '21', exchangeRate: '1500' }]);
  const catalog = await call(autos);
  expect(catalog.statusCode).toBe(200);
  const firstCar = catalog.body.data?.[0];
  expect(firstCar).toBeDefined();
  expect(firstCar).not.toHaveProperty('sold_at');
  expect(firstCar).not.toHaveProperty('deleted_at');
  sql.mockResolvedValueOnce([internalCar]);
  const publicDetail = await call(detail, { query: { id } });
  expect(publicDetail.statusCode).toBe(200);
  expect(publicDetail.body).not.toHaveProperty('sold_at');
  expect(publicDetail.body).not.toHaveProperty('deleted_at');
  sql.mockResolvedValueOnce([internalCar]);
  const adminDetail = await call(detail, { query: { id }, auth: true });
  expect(adminDetail.body).toMatchObject({ sold_at: null, deleted_at: null });
});

it('blocks every administrative method and archive transition before any SQL without credentials', async () => {
  const cases: RouteCase[] = [
    [autos, { method: 'POST', body: car }],
    ...['empty-trash', 'purge-expired'].map<RouteCase>(action => [autos, { method: 'POST', query: { action } }]),
    ...['all'].map<RouteCase>(photos => [autos, { query: { photos } }]),
    ...['trash', 'sold'].map<RouteCase>(key => [autos, { query: { [key]: 'only' } }]),
    [detail, { method: 'PUT', query: { id }, body: car }],
    [detail, { method: 'DELETE', query: { id } }],
    ...['restore', 'sell', 'unsell', 'permanent-delete'].map<RouteCase>(action => [detail, { method: 'POST', query: { id, action } }]),
    [config, { method: 'PUT', body: { clave: 'usd_to_ars_rate', valor: '1' } }],
    ...['overview', 'analytics', 'analytics-day'].map<RouteCase>(view => [config, { query: { scope: 'admin', view } }]),
  ];
  for (const [handler, request] of cases) {
    const result = await call(handler, request);
    expect(result.statusCode).toBe(401);
    expect(result.headers['Cache-Control']).toContain('no-store');
  }
  expect(sql).not.toHaveBeenCalled();
});

it.each(['deleted_at', 'sold_at', 'updated_at', 'fecha_agregacion', 'id', 'financiacion_foto_url'])('rejects mass assignment of %s even with valid administrator credentials', async field => {
  for (const [handler, request] of [[autos, { method: 'POST' }], [detail, { method: 'PUT', query: { id } }]] satisfies RouteCase[]) {
    const result = await call(handler, { ...request, body: { ...car, [field]: null }, auth: true });
    expect(result.statusCode).toBe(400);
  }
  expect(sql).not.toHaveBeenCalled();
});

it('keeps present and future internal columns out of both public catalog representations and detail', async () => {
  const internal = { ...car, id, propietario: 'Miguel', propietario_entidad: 'Privado',
    fotos_historial: { original: [] }, fecha_agregacion: 'private', updated_at: 'private',
    future_secret_column: 'private', financiacion_foto_url: 'private', deleted_at: null, sold_at: null };
  sql.mockResolvedValueOnce([{ data: [internal], total: 1, exchangeRate: '1500' }]);
  const result = await call(autos);
  expect(result.body.data).toEqual([{ ...car, id }]);
  expect(result.body.catalogData).toEqual([{ ...car, id }]);
  sql.mockResolvedValueOnce([internal]);
  expect((await call(detail, { query: { id } })).body).toEqual({ ...car, id });
  sql.mockResolvedValueOnce([internal]);
  const admin = await call(detail, { query: { id }, auth: true });
  expect(admin.body.future_secret_column).toBe('private');
  expect(admin.headers['Vercel-CDN-Cache-Control']).toBe('no-store');
  expect(admin.headers['CDN-Cache-Control']).toBe('no-store');
  expect((await call(detail, { query: { id } })).body).toEqual({ ...car, id });
});

it('rejects cross-site browser mutations and unknown actions without database access', async () => {
  const crossSite = await call(detail, { method: 'DELETE', query: { id }, auth: true, headers: { 'sec-fetch-site': 'cross-site' } });
  expect(crossSite.statusCode).toBe(403);
  const unknown = await call(autos, { method: 'POST', query: { action: 'typo' }, body: car, auth: true });
  expect(unknown.statusCode).toBe(400);
  expect(sql).not.toHaveBeenCalled();
});

it('treats SQL injection text as a bound value and rejects malicious sort expressions', async () => {
  const attack = "' OR 1=1; UPDATE autos SET deleted_at=NULL; --";
  expect((await call(autos, { query: { sortBy: attack } })).statusCode).toBe(400);
  expect(sql).not.toHaveBeenCalled();
  sql.mockResolvedValueOnce([{ data: [], total: 0, exchangeRate: '1500' }]);
  expect((await call(autos, { query: { query: attack } })).statusCode).toBe(200);
  expect(sql.unsafe.mock.calls.every(([fragment]) => !fragment.includes(attack))).toBe(true);
});
