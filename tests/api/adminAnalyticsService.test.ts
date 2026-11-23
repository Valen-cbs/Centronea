import { requireTestValue } from '../helpers/requireTestValue.js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { exportPKCS8, generateKeyPair, jwtVerify } from 'jose';
import { getAdminAnalytics, getAdminAnalyticsDay } from '../../api/_services/adminAnalyticsService.js';
import { invalidateData, resetDataCacheForTests } from '../../api/_lib/dataCache.js';

const names = vi.hoisted(() => vi.fn());
vi.mock('../../api/_repositories/autosRepository.js', () => ({ getAnalyticsVehicleNames: names }));

const reply = (data: unknown) => ({ ok: true, json: async () => data });
const fetchMock = vi.fn<(url: string | URL, init?: { body?: string }) => Promise<ReturnType<typeof reply> | { ok: false; status: number }>>();

beforeEach(() => {
  resetDataCacheForTests();
  names.mockReset().mockResolvedValue([]);
  for (const key of ['GA4_PROPERTY_ID', 'GA4_CLIENT_EMAIL', 'GA4_PRIVATE_KEY', 'VERCEL_ANALYTICS_TOKEN', 'VERCEL_ANALYTICS_PROJECT_ID', 'VERCEL_ANALYTICS_TEAM_ID']) vi.stubEnv(key, '');
  fetchMock.mockReset();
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
    vi.advanceTimersByTime(30_000);
    expect((await getAdminAnalytics()).fetchedAt).toBe(result.fetchedAt);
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
    expect(detailParams.get('limit')).toBe('100');
    expect(detailParams.get('since')).toBe('2026-10-14T00:00:00.000Z');
    expect(detailParams.get('until')).toBe('2026-10-14T23:59:59.999Z');
    expect(JSON.stringify(result)).not.toContain('private-vercel-token');
  });

  it('labels routes by full vehicle identity in one cached lookup without changing metrics', async () => {
    vi.stubEnv('VERCEL_ANALYTICS_TOKEN', 'token');
    vi.stubEnv('VERCEL_ANALYTICS_PROJECT_ID', 'project');
    const active = 'ce96e0ba-b9f2-4ee0-a704-8269d7ac67a4';
    const sold = 'ce96e0ba-b9f2-4ee0-a704-8269d7ac67a5';
    const trashed = 'ce96e0ba-b9f2-4ee0-a704-8269d7ac67a6';
    const missing = 'ce96e0ba-b9f2-4ee0-a704-8269d7ac67a7';
    const routes = [active, sold, trashed, missing].map(id => ({ requestPath: `/auto/${id}`, visitors: 4, pageviews: 12 }));
    routes.push({ requestPath: `/auto/${active}/`, visitors: 2, pageviews: 3 }, { requestPath: '/auto/invalid', visitors: 1, pageviews: 1 });
    names.mockResolvedValue([
      { id: active, marca: 'Chevrolet', modelo: 'Classic', anio: 2012 },
      { id: sold, marca: 'Toyota', modelo: 'Corolla', anio: 2020 },
      { id: trashed, marca: 'Ford', modelo: 'Focus', anio: 2017 },
    ]);
    fetchMock.mockImplementation(async url => reply({ data: new URL(url).searchParams.get('by') === 'requestPath' ? routes : [] }));
    const result = await getAdminAnalyticsDay('2026-10-14');
    expect(names).toHaveBeenCalledExactlyOnceWith(undefined);
    if (result.status !== 'connected') throw new Error(`Expected routes, got ${result.status}`);
    expect(result.routes[0]).toEqual({ name: `/auto/${active}`, vehicleLabel: 'Chevrolet Classic · 2012', visitors: 4, pageviews: 12 });
    expect(result.routes[1].vehicleLabel).toBe('Toyota Corolla · 2020');
    expect(result.routes[2].vehicleLabel).toBe('Ford Focus · 2017');
    expect(result.routes[3].vehicleLabel).toBeUndefined();
    expect(result.routes[4].vehicleLabel).toBe('Chevrolet Classic · 2012');
    expect(result.routes[5].vehicleLabel).toBeUndefined();
    await getAdminAnalyticsDay('2026-10-14');
    expect(names).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    await getAdminAnalyticsDay('2026-10-13');
    expect(names).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledTimes(4);
  });

  it('preserves visits if the vehicle name lookup fails', async () => {
    vi.stubEnv('VERCEL_ANALYTICS_TOKEN', 'token');
    vi.stubEnv('VERCEL_ANALYTICS_PROJECT_ID', 'project');
    const route = '/auto/ce96e0ba-b9f2-4ee0-a704-8269d7ac67a4';
    names.mockRejectedValue(new Error('Database unavailable'));
    const warning = vi.spyOn(console, 'warn').mockImplementation(() => {});
    fetchMock.mockImplementation(async url => reply({ data: new URL(url).searchParams.get('by') === 'requestPath' ? [{ requestPath: route, visitors: 4, pageviews: 12 }] : [] }));
    const result = await getAdminAnalyticsDay('2026-10-14');
    expect(result).toMatchObject({ status: 'connected', routes: [{ name: route, visitors: 4, pageviews: 12 }] });
    warning.mockRestore();
  });

  it('renames a vehicle in cached metrics after inventory changes without requesting metrics again', async () => {
    vi.stubEnv('VERCEL_ANALYTICS_TOKEN', 'token');
    vi.stubEnv('VERCEL_ANALYTICS_PROJECT_ID', 'project');
    const id = 'ce96e0ba-b9f2-4ee0-a704-8269d7ac67a4';
    names.mockResolvedValueOnce([{ id, marca: 'Ford', modelo: 'Anterior' }])
      .mockResolvedValueOnce([{ id, marca: 'Ford', modelo: 'Corregido' }]);
    fetchMock.mockImplementation(async url => reply({ data: new URL(url).searchParams.get('by') === 'requestPath'
      ? [{ requestPath: `/auto/${id}`, visitors: 4, pageviews: 12 }] : [] }));
    expect(await getAdminAnalyticsDay('2026-10-14')).toMatchObject({ routes: [{ vehicleLabel: 'Ford Anterior' }] });
    invalidateData('vehicles');
    expect(await getAdminAnalyticsDay('2026-10-14')).toMatchObject({ routes: [{ vehicleLabel: 'Ford Corregido' }] });
    expect(fetchMock).toHaveBeenCalledTimes(2);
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
    const assertion = new URLSearchParams(fetchMock.mock.calls[0][1]?.body).get('assertion');
    const { payload } = await jwtVerify(requireTestValue(assertion, 'OAuth assertion'), publicKey, { audience: 'https://oauth2.googleapis.com/token', issuer: 'analytics@test.iam.gserviceaccount.com' });
    expect(payload.scope).toBe('https://www.googleapis.com/auth/analytics.readonly');
    expect(fetchMock.mock.calls[1][0]).toBe('https://analyticsdata.googleapis.com/v1beta/properties/123456:batchRunReports');
    expect(JSON.parse(requireTestValue(fetchMock.mock.calls[1][1]?.body, 'analytics request body')).reports[0].dateRanges).toEqual([{ startDate: '2026-09-15', endDate: '2026-10-14' }]);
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

it('queries complete weekly and monthly ranges with distinct cached results', async () => {
  vi.stubEnv('VERCEL_ANALYTICS_TOKEN', 'token');
  vi.stubEnv('VERCEL_ANALYTICS_PROJECT_ID', 'project');
  fetchMock.mockResolvedValue(reply({ data: [] }));
  await getAdminAnalyticsDay('2026-10-05', '2026-10-11');
  expect(fetchMock).toHaveBeenCalledTimes(2);
  const week = new URL(fetchMock.mock.calls[0][0]).searchParams;
  expect(week.get('since')).toBe('2026-10-05T00:00:00.000Z');
  expect(week.get('until')).toBe('2026-10-11T23:59:59.999Z');
  await getAdminAnalyticsDay('2026-10-05', '2026-10-11');
  expect(fetchMock).toHaveBeenCalledTimes(2);
  await getAdminAnalyticsDay('2026-10-01', '2026-10-14');
  expect(fetchMock).toHaveBeenCalledTimes(4);
  await getAdminAnalyticsDay('2026-10-05');
  expect(fetchMock).toHaveBeenCalledTimes(6);
});

it.each(['2026-10-01', '2026-10-15', '2026-99-01', 'invalid'])('rejects invalid or reversed range end %s without querying a provider', async end => {
  expect(await getAdminAnalyticsDay('2026-10-05', end)).toEqual({ status: 'invalid_date' });
  expect(fetchMock).not.toHaveBeenCalled();
});
