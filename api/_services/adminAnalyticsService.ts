import { SignJWT, importPKCS8 } from 'jose';
import { rememberData } from '../_lib/dataCache.ts';
import { getAnalyticsVehicleNames } from '../_repositories/autosRepository.ts';
import type {
  AdminAnalytics, AdminAnalyticsDay, AnalyticsBreakdown, AnalyticsReport, ReportingPeriod,
} from '../../shared/adminAnalytics.ts';

const GOOGLE_SCOPE = 'https://www.googleapis.com/auth/analytics.readonly';

async function fetchJson<Result>(url: string, options: RequestInit = {}): Promise<Result> {
  const response = await fetch(url, { ...options, signal: AbortSignal.timeout(10_000) });
  if (!response.ok) {
    const error = Object.assign(new Error('Analytics provider unavailable'), { status: response.status });
    throw error;
  }
  return await response.json() as Result;
}

function metric(value: unknown): number {
  const parsed = Number(value);
  if (value === undefined || value === null || !Number.isFinite(parsed) || parsed < 0) {
    throw new Error('Invalid analytics metric');
  }
  return parsed;
}

function reportingPeriod(): ReportingPeriod {
  const end = new Date();
  end.setUTCHours(0, 0, 0, 0);
  const start = new Date(end);
  start.setUTCDate(start.getUTCDate() - 30);
  const yesterday = new Date(end.getTime() - 1);
  return { start: start.toISOString().slice(0, 10), end: yesterday.toISOString().slice(0, 10) };
}

interface GoogleReportRow {
  metricValues: { value: unknown }[];
  dimensionValues: { value: string }[];
}

async function googleReport(period: ReportingPeriod): Promise<AnalyticsReport> {
  const property = process.env.GA4_PROPERTY_ID;
  const email = process.env.GA4_CLIENT_EMAIL;
  const privateKey = process.env.GA4_PRIVATE_KEY;
  if (!property || !email || !privateKey) return { status: 'not_configured' };
  if (!/^\d+$/.test(property)) throw new Error('Invalid GA4 property');

  const key = await importPKCS8(privateKey.replace(/\\n/g, '\n'), 'RS256');
  const assertion = await new SignJWT({ scope: GOOGLE_SCOPE })
    .setProtectedHeader({ alg: 'RS256' }).setIssuer(email)
    .setAudience('https://oauth2.googleapis.com/token')
    .setIssuedAt().setExpirationTime('1h').sign(key);
  const token = await fetchJson<{ access_token?: string }>('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion }).toString(),
  });
  if (!token.access_token) throw new Error('Missing Google access token');
  const metrics = [{ name: 'totalUsers' }, { name: 'screenPageViews' }];
  const report = await fetchJson<{ reports?: { rows?: GoogleReportRow[] }[] }>(`https://analyticsdata.googleapis.com/v1beta/properties/${property}:batchRunReports`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token.access_token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ reports: [
      { dateRanges: [{ startDate: period.start, endDate: period.end }], metrics },
      { dateRanges: [{ startDate: period.start, endDate: period.end }], dimensions: [{ name: 'date' }], metrics: [{ name: 'screenPageViews' }], orderBys: [{ dimension: { dimensionName: 'date' } }] },
    ] }),
  });
  if (!Array.isArray(report.reports) || report.reports.length !== 2) throw new Error('Invalid Google report');
  const [totals, daily] = report.reports;
  const values = totals.rows?.[0]?.metricValues;
  return {
    status: 'connected', visitors: values ? metric(values[0]?.value) : 0,
    pageviews: values ? metric(values[1]?.value) : 0,
    daily: (daily.rows || []).map(row => ({ date: row.dimensionValues[0].value.replace(/^(\d{4})(\d{2})(\d{2})$/, '$1-$2-$3'), pageviews: metric(row.metricValues[0].value) })),
  };
}

function metricRow(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object') throw new Error('Invalid analytics row');
  return value as Record<string, unknown>;
}

async function vercelReport(period: ReportingPeriod): Promise<AnalyticsReport> {
  const token = process.env.VERCEL_ANALYTICS_TOKEN;
  const project = process.env.VERCEL_ANALYTICS_PROJECT_ID;
  if (!token || !project) return { status: 'not_configured' };
  const params = new URLSearchParams({ projectId: project, since: `${period.start}T00:00:00.000Z`, until: `${period.end}T23:59:59.999Z` });
  if (process.env.VERCEL_ANALYTICS_TEAM_ID) params.set('teamId', process.env.VERCEL_ANALYTICS_TEAM_ID);
  const query = async (by: 'environment' | 'day') => {
    const search = new URLSearchParams(params);
    search.set('by', by);
    return fetchJson<{ data?: unknown }>(`https://api.vercel.com/v1/query/web-analytics/visits/aggregate?${search}`, { headers: { Authorization: `Bearer ${token}` } });
  };
  // Vercel exige al menos una dimensión en by. El entorno de producción devuelve
  // una única fila, que permite obtener el total sin sumar visitantes entre días.
  const [totals, daily] = await Promise.all([query('environment'), query('day')]);
  if (!Array.isArray(daily.data) || !Array.isArray(totals.data) || totals.data.length > 1) throw new Error('Invalid Vercel report');
  const total = totals.data.length ? metricRow(totals.data[0]) : null;
  return {
    status: 'connected', visitors: total ? metric(total.visitors) : 0, pageviews: total ? metric(total.pageviews) : 0,
    daily: daily.data.map(value => {
      const row = metricRow(value);
      if (typeof row.timestamp !== 'string') throw new Error('Invalid analytics timestamp');
      return { date: row.timestamp.slice(0, 10), visitors: metric(row.visitors), pageviews: metric(row.pageviews) };
    }),
  };
}

function analyticsDayParams(day: string, end: string, projectId: string) {
  // En dimensiones distintas de "day", Vercel interpreta una fecha simple
  // como una ventana de una hora. Enviar el día completo en UTC mantiene los
  // desgloses alineados con la serie diaria y evita mostrar cifras parciales.
  const params = new URLSearchParams({
    projectId,
    since: `${day}T00:00:00.000Z`,
    until: `${end}T23:59:59.999Z`,
  });
  if (process.env.VERCEL_ANALYTICS_TEAM_ID) params.set('teamId', process.env.VERCEL_ANALYTICS_TEAM_ID);
  return params;
}

async function vercelDayQuery(day: string, end: string, by: 'requestPath' | 'country', project: string, token: string) {
  const params = analyticsDayParams(day, end, project);
  params.set('by', by);
  // Include the dealership's full route breakdown instead of Vercel's default top ten.
  if (by === 'requestPath') params.set('limit', '100');
  return fetchJson<{ data?: unknown }>(`https://api.vercel.com/v1/query/web-analytics/visits/aggregate?${params}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
}

function analyticsBreakdown(data: unknown, key: 'requestPath' | 'country', limit = 10): AnalyticsBreakdown[] {
  if (!Array.isArray(data)) throw new Error('Invalid Vercel breakdown');
  return data.map(value => {
    const row = metricRow(value);
    return {
      name: String(row[key] || 'Desconocido').slice(0, 100),
      visitors: metric(row.visitors),
      pageviews: metric(row.pageviews),
    };
  }).sort((a, b) => b.pageviews - a.pageviews).slice(0, limit);
}

function vehicleIdFromRoute(route: string): string | undefined {
  return /^\/auto\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})(?:\/)?(?:[?#].*)?$/i.exec(route)?.[1].toLowerCase();
}

async function labelVehicleRoutes(routes: AnalyticsBreakdown[]): Promise<AnalyticsBreakdown[]> {
  const ids = [...new Set(routes.map(row => vehicleIdFromRoute(row.name)).filter(Boolean))];
  if (!ids.length) return routes;
  let vehicles: Awaited<ReturnType<typeof getAnalyticsVehicleNames>>;
  try {
    vehicles = await rememberData('vehicles', { type: 'analytics-names' },
      () => getAnalyticsVehicleNames(undefined), { ttlSeconds: 120 });
  }
  catch {
    // Keep Vercel's metrics available if the optional name lookup fails.
    console.warn('[analytics] No se pudieron consultar los nombres de vehículos');
    return routes;
  }
  const labels = new Map(vehicles.map(car => {
    const name = [car.marca, car.modelo].filter(Boolean).join(' ').trim();
    return [String(car.id).toLowerCase(), name ? [name, car.anio].filter(Boolean).join(' · ') : ''];
  }));
  return routes.map(row => {
    const id = vehicleIdFromRoute(row.name);
    const label = id ? labels.get(id) : undefined;
    return label ? { ...row, vehicleLabel: label } : row;
  });
}

export async function getAdminAnalyticsDay(day: unknown, end: unknown = day): Promise<AdminAnalyticsDay> {
  if (typeof day !== 'string' || typeof end !== 'string') return { status: 'invalid_date' };
  const date = /^\d{4}-\d{2}-\d{2}$/.test(day || '') ? new Date(`${day}T00:00:00Z`) : null;
  const period = reportingPeriod();
  const endDate = /^\d{4}-\d{2}-\d{2}$/.test(end || '') ? new Date(`${end}T00:00:00Z`) : null;
  if (!endDate || Number.isNaN(endDate.getTime()) || endDate.toISOString().slice(0, 10) !== end || end < day || end > period.end) return { status: 'invalid_date' };
  if (!date || Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== day || day < period.start || day > period.end) {
    return { status: 'invalid_date' };
  }
  const project = process.env.VERCEL_ANALYTICS_PROJECT_ID;
  const token = process.env.VERCEL_ANALYTICS_TOKEN;
  if (!token || !project) return { status: 'not_configured' };

  const metrics = await rememberData('admin-analytics-day', { day, end, routeLimit: 100 }, async () => {
    const [routes, countries] = await Promise.all([
      vercelDayQuery(day, end, 'requestPath', project, token),
      vercelDayQuery(day, end, 'country', project, token),
    ]);
    return {
      routes: analyticsBreakdown(routes.data, 'requestPath', 100),
      countries: analyticsBreakdown(countries.data, 'country'),
    };
  }, { ttlSeconds: 120 });
  return { status: 'connected', day, routes: await labelVehicleRoutes(metrics.routes), countries: metrics.countries };
}

export async function getAdminAnalytics(): Promise<AdminAnalytics> {
  const period = reportingPeriod();
  const load = (provider: 'google' | 'vercel', producer: (period: ReportingPeriod) => Promise<AnalyticsReport>) =>
    rememberData('admin-analytics', { provider, ...period }, async () => {
      const report = await producer(period).catch((): AnalyticsReport => ({ status: 'unavailable' }));
      return { report, fetchedAt: Date.now() };
    }, { ttlSeconds: ({ report }) => report.status === 'unavailable' ? 15 : 120 });
  const [google, vercel] = await Promise.all([load('google', googleReport), load('vercel', vercelReport)]);
  const connected = [google, vercel].filter(value => value.report.status === 'connected');
  const oldest = Math.min(...(connected.length ? connected : [google, vercel]).map(value => value.fetchedAt));
  return { period, google: google.report, vercel: vercel.report, fetchedAt: new Date(oldest).toISOString() };
}
