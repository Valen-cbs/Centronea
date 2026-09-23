import { beforeEach, describe, expect, it, vi } from 'vitest';

const { sql } = vi.hoisted(() => ({ sql: vi.fn() }));
vi.mock('../../api/_lib/db.js', () => ({ getSql: () => sql }));
vi.mock('../../api/_services/autoService.js', () => ({
  getCatalog: vi.fn().mockResolvedValue({ data: [], total: 0 }),
}));
vi.mock('../../api/_services/configService.js', () => ({
  getPublicConfig: vi.fn().mockResolvedValue({ usd_to_ars_rate: '1400' }),
}));

import warmupHandler from '../../api/cron/warmup.js';

function mockResponse() {
  return {
    statusCode: 200,
    headers: {},
    setHeader(k, v) { this.headers[k] = v; },
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; },
  };
}

describe('Warmup Cron Handler (/api/cron/warmup)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    delete process.env.CRON_SECRET;
  });

  it('rejects unsupported HTTP methods with 405', async () => {
    const res = mockResponse();
    await warmupHandler({ method: 'PUT', headers: {} }, res);
    expect(res.statusCode).toBe(405);
  });

  it('enforces CRON_SECRET authorization when configured', async () => {
    process.env.CRON_SECRET = 'secret123';
    const unauthorizedRes = mockResponse();
    await warmupHandler({ method: 'GET', headers: {}, query: {} }, unauthorizedRes);
    expect(unauthorizedRes.statusCode).toBe(401);

    const authorizedRes = mockResponse();
    sql.mockResolvedValueOnce([{ count: 15 }]);
    await warmupHandler({
      method: 'GET',
      headers: { authorization: 'Bearer secret123' },
      query: {},
    }, authorizedRes);
    expect(authorizedRes.statusCode).toBe(200);
    expect(authorizedRes.body.ok).toBe(true);
    expect(authorizedRes.body.activeCars).toBe(15);
  });

  it('executes keep-alive query and warms cache without CRON_SECRET in open mode', async () => {
    const res = mockResponse();
    sql.mockResolvedValueOnce([{ count: 20 }]);

    await warmupHandler({ method: 'GET', headers: {}, query: {} }, res);

    expect(res.statusCode).toBe(200);
    expect(res.body.ok).toBe(true);
    expect(res.body.status).toBe('warm');
    expect(res.body.activeCars).toBe(20);
    expect(res.headers['Cache-Control']).toBe('no-store, no-cache, must-revalidate');
  });
});
