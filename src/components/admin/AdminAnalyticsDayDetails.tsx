import type { LucideIcon } from 'lucide-react';
import type { AdminAnalyticsDay, AnalyticsBreakdown } from '../../../shared/adminAnalytics.js';
import { useMemo, useState } from 'react';
import AdminAnalyticsSelect from './AdminAnalyticsSelect.jsx';
import { BarChart3, CarFront, Globe2 } from 'lucide-react';

const number = new Intl.NumberFormat('es-AR');
const countries = new Intl.DisplayNames(['es-AR'], { type: 'region' });
type Metric = 'pageviews' | 'visitors';

type BreakdownProps = {
  title: string;
  icon: LucideIcon;
  rows: AnalyticsBreakdown[];
  sortBy: Metric;
  vehicles?: boolean;
};

const isVehicle = (row: AnalyticsBreakdown) => /^\/auto\//.test(row.name);
function dateLabel(date: string) {
  return new Date(`${date}T12:00:00Z`).toLocaleDateString('es-AR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
}
function countryLabel(code: string) {
  if (code === 'Others') return 'Otros países';
  try { return countries.of(code) || code; } catch { return code; }
}
function metricLabel(value: number, singular: string, plural: string) {
  return `${number.format(value)} ${value === 1 ? singular : plural}`;
}
function Breakdown({ title, icon: Icon, rows, sortBy, vehicles = false }: BreakdownProps) {
  const sorted = [...rows].sort((a, b) => b[sortBy] - a[sortBy]);
  const max = Math.max(1, ...sorted.map(row => row[sortBy]));
  return <section className={`admin-home-day-breakdown${vehicles ? ' admin-vehicle-ranking' : ''}`} aria-label={title}>
    <h4><Icon aria-hidden="true" />{title}{vehicles && <span>{metricLabel(rows.length, 'vehículo', 'vehículos')}</span>}</h4>
    {sorted.length ? <ol>{sorted.map((row, index) => <li key={row.name} className="admin-breakdown-row">
      <div className="admin-breakdown-label"><span>{vehicles && <b className="admin-ranking-position">{index + 1}</b>}{row.vehicleLabel || (isVehicle(row) ? 'Vehículo no disponible' : row.name === '/' ? 'Inicio' : row.name === 'Others' ? 'Otras páginas' : row.name)}</span><strong>{number.format(row[sortBy])}</strong></div>
      <div className="admin-breakdown-track" aria-hidden="true"><span style={{ width: `${row[sortBy] / max * 100}%` }} /></div>
      <small>{metricLabel(row.visitors, 'visitante', 'visitantes')} · {metricLabel(row.pageviews, 'vista', 'vistas')}</small>
    </li>)}</ol> : <p className="admin-home-day-empty">No se registró actividad en este período.</p>}
  </section>;
}
export default function AdminAnalyticsDayDetails({ date, endDate = date, granularity = 'day', details, loading, error }: {
  date: string;
  endDate?: string;
  granularity?: 'day' | 'week' | 'month';
  details?: AdminAnalyticsDay | null;
  loading?: boolean;
  error?: boolean | string | null;
}) {
  const [sortBy, setSortBy] = useState<Metric>('pageviews');
  const countryRows = useMemo(() => (details?.status === 'connected' ? details.countries : []).map(row => ({ ...row, name: countryLabel(row.name) })), [details]);
  const routes = details?.status === 'connected' ? details.routes : [];
  const periodLabel = granularity === 'day' ? `Detalle del ${dateLabel(date)}` : `Detalle por ${granularity === 'week' ? 'semana' : 'mes'}`;
  return <section className="admin-home-day-details" aria-labelledby="admin-home-day-title" aria-busy={loading}>
    <div className="admin-home-day-heading">
      <div><h3 id="admin-home-day-title">{periodLabel}</h3>{granularity !== 'day' && <p className="admin-chart-hint">{dateLabel(date)} — {dateLabel(endDate)}</p>}</div>
      <AdminAnalyticsSelect<Metric> label="Ordenar detalle" value={sortBy} onChange={setSortBy} options={[{ value: 'pageviews', label: 'Vistas' }, { value: 'visitors', label: 'Visitantes' }]} />
    </div>
    {loading && <p className="admin-home-day-message" role="status">Consultando el período…</p>}
    {error || details?.status === 'unavailable' ? <p className="admin-home-day-message" role="status">No se pudo cargar el detalle de este período.</p> : null}
    {details?.status === 'connected' && <div className="admin-home-day-grid">
      <Breakdown title="Vehículos vistos" icon={CarFront} rows={routes.filter(isVehicle)} sortBy={sortBy} vehicles />
      <div className="admin-breakdown-secondary">
        <Breakdown title="Páginas visitadas" icon={BarChart3} rows={routes.filter(row => !isVehicle(row))} sortBy={sortBy} />
        <Breakdown title="Países" icon={Globe2} rows={countryRows} sortBy={sortBy} />
      </div>
    </div>}
  </section>;
}
