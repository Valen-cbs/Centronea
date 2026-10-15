import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { exportPKCS8, generateKeyPair, jwtVerify } from 'jose';
import { getAdminAnalytics, getAdminAnalyticsDay } from '../../api/_services/adminAnalyticsService.js';
import { resetDataCacheForTests } from '../../api/_lib/dataCache.js';

const reply = data => ({ ok: true, json: async () => data });
let fetchMock;

beforeEach(() => {
  resetDataCacheForTests();
  for (const key of ['GA4_PROPERTY_ID', 'GA4_CLIENT_EMAIL', 'GA4_PRIVATE_KEY', 'VERCEL_ANALYTICS_TOKEN', 'VERCEL_ANALYTICS_PROJECT_ID', 'VERCEL_ANALYTICS_TEAM_ID']) vi.stubEnv(key, '');
  fetchMock = vi.fn();
  vi.stubGlobal('fetch', fetchMock);
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-10-15T01:30:00Z'));
});
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); vi.useRealTimers(); });

describe('admin analytics integrations', () => {
  it('does not call providers or invent zero visits when credentials are missing', async () => {
    const result = await getAdminAnalytics();
    expect(result.google).toEqual({ status: 'not_configured' });
    expect(result.vercel).toEqual({ status: 'not_configured' });
    expect(result.period).toEqual({ start: '2026-09-15', end: '2026-10-14' });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('uses the Vercel period total for unique visitors, isolates Google and caches repeated requests', async () => {
    vi.stubEnv('VERCEL_ANALYTICS_TOKEN', 'private-vercel-token');
    vi.stubEnv('VERCEL_ANALYTICS_PROJECT_ID', 'prj_test');
    vi.stubEnv('VERCEL_ANALYTICS_TEAM_ID', 'team_test');
    fetchMock.mockImplementation(async url => reply(new URL(url).searchParams.get('by') === 'environment'
      ? { data: [{ environment: 'production', visitors: 15, pageviews: 60 }] }
      : { data: [{ timestamp: '2026-10-01T00:00:00Z', visitors: 10, pageviews: 30 }, { timestamp: '2026-10-02T00:00:00Z', visitors: 10, pageviews: 30 }] }));
    const result = await getAdminAnalytics();
    expect(result.vercel).toMatchObject({ status: 'connected', visitors: 15, pageviews: 60, daily: [{ date: '2026-10-01', pageviews: 30 }, { date: '2026-10-02', pageviews: 30 }] });
    expect(result.google.status).toBe('not_configured');
    const url = new URL(fetchMock.mock.calls[0][0]);
    expect(url.searchParams.get('by')).toBe('environment');
    expect(url.searchParams.get('teamId')).toBe('team_test');
    expect(url.searchParams.get('until')).toBe('2026-10-14T23:59:59.999Z');
    await getAdminAnalytics();
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(JSON.stringify(result)).not.toContain('private-vercel-token');
  });

  it('returns full-day routes and countries without querying custom events', async () => {
    vi.stubEnv('VERCEL_ANALYTICS_TOKEN', 'private-vercel-token');
    vi.stubEnv('VERCEL_ANALYTICS_PROJECT_ID', 'prj_test');
    vi.stubEnv('VERCEL_ANALYTICS_TEAM_ID', 'team_test');
    fetchMock.mockImplementation(async url => {
      const parsed = new URL(url);
      return reply({ data: parsed.searchParams.get('by') === 'requestPath'
        ? [{ requestPath: '/', visitors: 9, pageviews: 17 }]
        : [{ country: 'AR', visitors: 8, pageviews: 15 }] });
    });
    const result = await getAdminAnalyticsDay('2026-10-14');
    expect(result).toEqual({
      status: 'connected', day: '2026-10-14',
      routes: [{ name: '/', visitors: 9, pageviews: 17 }],
      countries: [{ name: 'AR', visitors: 8, pageviews: 15 }],
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    const detailParams = new URL(fetchMock.mock.calls[0][0]).searchParams;
    expect(detailParams.get('since')).toBe('2026-10-14T00:00:00.000Z');
    expect(detailParams.get('until')).toBe('2026-10-14T23:59:59.999Z');
    expect(JSON.stringify(result)).not.toContain('private-vercel-token');
  });

  it.each(['not-a-date', '2026-99-99', '2026-08-31'])('rejects invalid or out-of-period daily queries (%s)', async day => {
    expect(await getAdminAnalyticsDay(day)).toEqual({ status: 'invalid_date' });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('signs a read-only Google assertion and queries the numeric GA4 property', async () => {
    const { privateKey, publicKey } = await generateKeyPair('RS256');
    vi.stubEnv('GA4_PROPERTY_ID', '123456');
    vi.stubEnv('GA4_CLIENT_EMAIL', 'analytics@test.iam.gserviceaccount.com');
    vi.stubEnv('GA4_PRIVATE_KEY', (await exportPKCS8(privateKey)).replace(/\n/g, '\\n'));
    fetchMock.mockResolvedValueOnce(reply({ access_token: 'private-google-token' })).mockResolvedValueOnce(reply({ reports: [
      { rows: [{ metricValues: [{ value: '28' }, { value: '94' }] }] },
      { rows: [{ dimensionValues: [{ value: '20261001' }], metricValues: [{ value: '94' }] }] },
    ] }));
    const result = await getAdminAnalytics();
    expect(result.google).toMatchObject({ status: 'connected', visitors: 28, pageviews: 94, daily: [{ date: '2026-10-01', pageviews: 94 }] });
    const assertion = new URLSearchParams(fetchMock.mock.calls[0][1].body).get('assertion');
    const { payload } = await jwtVerify(assertion, publicKey, { audience: 'https://oauth2.googleapis.com/token', issuer: 'analytics@test.iam.gserviceaccount.com' });
    expect(payload.scope).toBe('https://www.googleapis.com/auth/analytics.readonly');
    expect(fetchMock.mock.calls[1][0]).toBe('https://analyticsdata.googleapis.com/v1beta/properties/123456:batchRunReports');
    expect(JSON.parse(fetchMock.mock.calls[1][1].body).reports[0].dateRanges).toEqual([{ startDate: '2026-09-15', endDate: '2026-10-14' }]);
    expect(JSON.stringify(result)).not.toContain('private-google-token');
  });

  it.each([null, { visitors: 'invalid', pageviews: 1 }])('treats malformed Vercel metrics as unavailable, not zero (%j)', async data => {
    vi.stubEnv('VERCEL_ANALYTICS_TOKEN', 'token');
    vi.stubEnv('VERCEL_ANALYTICS_PROJECT_ID', 'project');
    fetchMock.mockImplementation(async url => reply({ data: new URL(url).searchParams.get('by') === 'environment' ? data : [] }));
    expect((await getAdminAnalytics()).vercel).toEqual({ status: 'unavailable' });
  });

  it('handles provider access failures without exposing upstream messages or preventing the other integration', async () => {
    vi.stubEnv('VERCEL_ANALYTICS_TOKEN', 'secret');
    vi.stubEnv('VERCEL_ANALYTICS_PROJECT_ID', 'project');
    fetchMock.mockResolvedValue({ ok: false, status: 403 });
    const result = await getAdminAnalytics();
    expect(result.vercel).toEqual({ status: 'unavailable' });
    expect(result.google).toEqual({ status: 'not_configured' });
    expect(JSON.stringify(result)).not.toContain('secret');
  });
});
