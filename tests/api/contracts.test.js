import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SignJWT } from 'jose';
const { sql, storage } = vi.hoisted(() => ({ sql: vi.fn(), storage: vi.fn() }));
vi.mock('../../api/_lib/db.js', () => ({ getSql: () => sql }));
vi.mock('../../api/_services/storageService.js', () => ({ deleteImagesFromR2: storage, uploadImage: vi.fn() }));
import autos from '../../api/autos.js';
import detail from '../../api/autos/[id].js';
import config from '../../api/config.js';
import { apiHandler } from '../../api/_lib/apiHandler.js';
import { resetDataCacheForTests } from '../../api/_lib/dataCache.js';

const id = '00000000-0000-4000-8000-000000000001';
const car = { marca: 'Ford', modelo: 'Ranger', anio: 2023, kilometros: 100, precio: 10000, precio_ars: null,
  estado: 'Usado', fotos: ['https://photos.example/autos/one.webp'] };
let token;
function response() {
  return { statusCode: 200, headers: {}, setHeader(key, value) { this.headers[key] = value; },
    status(code) { this.statusCode = code; return this; }, json(body) { this.body = body; return this; } };
}
async function call(handler, { method = 'GET', query = {}, body, auth = false, headers = {} } = {}) {
  const res = response();
  await handler({ method, query, body, headers: { ...(auth ? { authorization: `Bearer ${token}` } : {}), ...headers } }, res);
  return res;
}
beforeEach(async () => {
  resetDataCacheForTests();
  sql.mockReset(); sql.unsafe = vi.fn(value => value); storage.mockReset().mockResolvedValue(undefined);
  process.env.ADMIN_JWT_SECRET = 'test-secret-at-least-thirty-two-characters';
  token = await new SignJWT({ username: 'admin' }).setProtectedHeader({ alg: 'HS256' }).setIssuedAt().setExpirationTime('1h')
    .sign(new TextEncoder().encode(process.env.ADMIN_JWT_SECRET));
});

describe('HTTP contracts through services and repository', () => {
  it('requires auth for administrative listing and all writes before querying DB', async () => {
    expect((await call(autos, { query: { photos: 'all' } })).statusCode).toBe(401);
    expect((await call(autos, { method: 'POST', body: car })).statusCode).toBe(401);
    expect(sql).not.toHaveBeenCalled();
  });
  it('returns only public configuration and authenticates private reads', async () => {
    sql.mockResolvedValue([{ clave: 'usd_to_ars_rate', valor: '1500' }, { clave: 'agent_business_guide', valor: 'private' }]);
    const publicResult = await call(config);
    expect(publicResult.body).toEqual({ usd_to_ars_rate: '1500' });
    expect(publicResult.headers['Cache-Control']).toBe('public, max-age=0, s-maxage=60, stale-while-revalidate=86400');
    expect((await call(config, { query: { scope: 'admin' } })).statusCode).toBe(401);
    expect((await call(config, { query: { scope: 'admin' }, auth: true })).body.agent_business_guide).toBe('private');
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
  it('preserves images referenced by another vehicle during an update', async () => {
    sql.mockResolvedValueOnce([{ id, cleanup_urls: car.fotos, cleanup_job_id: 8 }])
      .mockResolvedValueOnce([{ url: car.fotos[0] }]).mockResolvedValueOnce([]).mockResolvedValueOnce([]);
    await call(detail, { method: 'PUT', query: { id }, body: car, auth: true });
    expect(storage).toHaveBeenCalledWith([]);
    const updateSql = sql.mock.calls[0][0].join(' ');
    expect(updateSql).toContain('EXCEPT SELECT unnest(previous.fotos) AS url FROM previous');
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
      const err = new Error('FK violation internal details');
      err.code = '23503';
      throw err;
    });
    const fkRes = await call(fkHandler);
    expect(fkRes.statusCode).toBe(409);
    expect(fkRes.body.error).toContain('un recurso relacionado no existe');

    // Unique violation error
    const uniqueHandler = apiHandler(() => {
      const err = new Error('Unique violation internal');
      err.code = '23505';
      throw err;
    });
    const uniqueRes = await call(uniqueHandler);
    expect(uniqueRes.statusCode).toBe(409);
    expect(uniqueRes.body.error).toContain('Ya existe un registro con esos datos');

    // Not null violation error
    const notNullHandler = apiHandler(() => {
      const err = new Error('Not null violation');
      err.code = '23502';
      err.column = 'marca';
      throw err;
    });
    const notNullRes = await call(notNullHandler);
    expect(notNullRes.statusCode).toBe(400);
    expect(notNullRes.body.error).toBe('Falta un dato obligatorio (marca).');

    // Connection error
    const connHandler = apiHandler(() => {
      const err = new Error('Connection refused');
      err.code = '08006';
      throw err;
    });
    const connRes = await call(connHandler);
    expect(connRes.statusCode).toBe(503);
    expect(connRes.body.error).toContain('base de datos no está disponible');

    log.mockRestore();
  });
  it('uses current configuration for each catalog query and ignores client rate', async () => {
    sql.mockResolvedValueOnce([{ clave: 'usd_to_ars_rate', valor: '1500' }])
      .mockResolvedValueOnce([{ total: 1, data: [car] }])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([{ clave: 'usd_to_ars_rate', valor: '1600' }])
      .mockResolvedValueOnce([{ total: 0, data: [] }]);
    const first = await call(autos, { query: { rate: '1' } });
    expect(first.body.total).toBe(1);
    expect(first.headers['Cache-Control']).toBe('public, max-age=0, s-maxage=120, stale-while-revalidate=86400');
    expect((await call(autos, { method: 'HEAD' })).statusCode).toBe(200);
    expect((await call(config, { method: 'PUT', auth: true,
      body: { clave: 'usd_to_ars_rate', valor: '1600' } })).body).toEqual({ ok: true });
    const second = await call(autos);
    expect(second.body.total).toBe(0);
    expect(sql.mock.calls[1].slice(1)).toContain(1500);
    expect(sql.mock.calls[4].slice(1)).toContain(1600);
  });
  it('serves active vehicle photos with Edge CDN cache headers', async () => {
    sql.mockResolvedValueOnce([{ fotos: car.fotos }]);
    const result = await call(detail, { query: { id, fotosOnly: '1' } });
    expect(result.statusCode).toBe(200);
    expect(result.body).toEqual({ fotos: car.fotos });
    expect(result.headers['Cache-Control']).toBe('public, max-age=0, s-maxage=300, stale-while-revalidate=86400');
    expect(sql.mock.calls[0][0].join(' ')).toContain('deleted_at IS NULL');
  });
  it('returns 404 for photos of a vehicle in the trash', async () => {
    sql.mockResolvedValueOnce([]);
    const result = await call(detail, { query: { id, fotosOnly: '1' } });
    expect(result.statusCode).toBe(404);
    expect(sql.mock.calls[0][0].join(' ')).toContain('deleted_at IS NULL');
  });
  it('executes purge and cleanup when invoked by cron header', async () => {
    sql.mockResolvedValueOnce([{ count: 0 }])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([{ clave: 'usd_to_ars_rate', valor: '1500' }])
      .mockResolvedValueOnce([{ total: 0, data: [] }]);
    const result = await call(autos, { headers: { 'x-vercel-cron': '1' } });
    expect(result.statusCode).toBe(200);
    expect(sql.mock.calls[0][0].join(' ')).toContain('deleted_at < NOW()');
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
    .mockResolvedValueOnce([{...car,id,precio:30000}]);
  const result = await call(config);
  const carousel = JSON.parse(result.body.centronea_carousel_config);
  expect(carousel.initialCars).toHaveLength(1);
  expect(carousel.initialCars[0].precio).toBe(30000);
});
