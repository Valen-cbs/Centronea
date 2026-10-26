import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ auth: vi.fn(), summary: vi.fn(), analytics: vi.fn(), analyticsDay: vi.fn(), publicConfig: vi.fn(), adminConfig: vi.fn() }));
vi.mock('../../api/_lib/auth.js', () => ({ verifyToken: mocks.auth }));
vi.mock('../../api/_repositories/autosRepository.js', () => ({ getAdminInventorySummary: mocks.summary }));
vi.mock('../../api/_services/adminAnalyticsService.js', () => ({ getAdminAnalytics: mocks.analytics, getAdminAnalyticsDay: mocks.analyticsDay }));
vi.mock('../../api/_services/configService.js', () => ({ getPublicConfig: mocks.publicConfig, getAllAdminConfig: mocks.adminConfig, updateConfigValue: vi.fn() }));
import handler from '../../api/config.js';

const response = () => ({ statusCode: 200, headers: {}, body: null,
  setHeader(key, value) { this.headers[key] = value; },
  status(code) { this.statusCode = code; return this; },
  json(body) { this.body = body; return this; },
});

beforeEach(() => { vi.resetAllMocks(); mocks.auth.mockResolvedValue(undefined); });

describe('protected admin overview in the existing config function', () => {
  it.each(['overview', 'analytics', 'analytics-day'])('rejects unauthorized %s requests before reading any data', async view => {
    mocks.auth.mockRejectedValue(new Error('Invalid token'));
    const res = response();
    await handler({ method: 'GET', query: { scope: 'admin', view }, headers: {} }, res);
    expect(res.statusCode).toBe(401);
    expect(mocks.summary).not.toHaveBeenCalled();
    expect(mocks.analytics).not.toHaveBeenCalled();
    expect(mocks.analyticsDay).not.toHaveBeenCalled();
    expect(res.headers['Cache-Control']).toBe('no-store');
  });

  it('returns selected-day analytics through the existing config function', async () => {
    mocks.analyticsDay.mockResolvedValue({ status: 'connected', day: '2026-10-14' });
    const res = response();
    await handler({ method: 'GET', query: { scope: 'admin', view: 'analytics-day', date: '2026-10-14' }, headers: {} }, res);
    expect(res.body).toEqual({ status: 'connected', day: '2026-10-14' });
    expect(mocks.analyticsDay).toHaveBeenCalledWith('2026-10-14', undefined);
    expect(res.headers['Cache-Control']).toBe('private, no-store');
  });

  it('returns counts across the whole inventory with no shared CDN caching', async () => {
    mocks.summary.mockResolvedValue({ total: 46, published: 31, sold: 12, trash: 3 });
    const res = response();
    await handler({ method: 'GET', query: { scope: 'admin', view: 'overview' }, headers: {} }, res);
    expect(res.body).toEqual({ total: 46, published: 31, sold: 12, trash: 3 });
    expect(res.headers['Cache-Control']).toBe('private, no-store');
    expect(mocks.adminConfig).not.toHaveBeenCalled();
    expect(mocks.analytics).not.toHaveBeenCalled();
  });

  it('keeps the public config projection and its SWR headers when a dashboard view is requested without admin scope', async () => {
    mocks.publicConfig.mockResolvedValue({ usd_to_ars_rate: '1400' });
    const res = response();
    await handler({ method: 'GET', query: { view: 'analytics' }, headers: {} }, res);
    expect(res.body).toEqual({ usd_to_ars_rate: '1400' });
    expect(res.headers['Cache-Control']).toBe('public, max-age=0, s-maxage=60, stale-while-revalidate=86400');
    expect(mocks.analytics).not.toHaveBeenCalled();
  });
});
