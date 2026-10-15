import { useMemo, useState } from 'react';
import AdminAnalyticsSelect from './AdminAnalyticsSelect.jsx';
import { BarChart3, Globe2 } from 'lucide-react';

const number = new Intl.NumberFormat('es-AR');
const countries = new Intl.DisplayNames(['es-AR'], { type: 'region' });

function routeLabel(route) {
  if (route === '/') return 'Inicio';
  if (/^\/auto\//.test(route)) return 'Ficha de vehículo';
  return route;
}

function dateLabel(date) {
  return new Date(`${date}T12:00:00Z`).toLocaleDateString('es-AR', {
    day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC',
  });
}

function countryLabel(code) {
  try { return countries.of(code) || code; } catch { return code; }
}

function vehicleRouteLabel(route, index) {
  const id = route.replace(/^\/auto\//, '').split(/[/?#]/)[0];
  const shortId = id.length > 12 ? id.slice(0, 8) : id;
  return shortId ? `Vehículo ${shortId}` : `Vehículo ${index + 1}`;
}

function metricLabel(value, singular, plural) {
  return `${number.format(value)} ${value === 1 ? singular : plural}`;
}

function Breakdown({ title, icon: Icon, rows, formatName = value => value, emptyLabel, sortBy }) {
  const vehicleRows = title === 'Páginas visitadas'
    ? rows.filter(row => /^\/auto\//.test(row.name)).sort((a, b) => b[sortBy] - a[sortBy])
    : [];
  const otherRows = title === 'Páginas visitadas'
    ? rows.filter(row => !/^\/auto\//.test(row.name))
    : rows;
  const visibleRows = otherRows.map(row => ({ ...row, name: formatName(row.name) }));
  if (vehicleRows.length) {
    visibleRows.push({
      name: 'Fichas de vehículos',
      pageviews: vehicleRows.reduce((sum, row) => sum + row.pageviews, 0),
      vehicles: vehicleRows,
    });
  }
  visibleRows.sort((a, b) => (b[sortBy] ?? -1) - (a[sortBy] ?? -1));
  return <section className="admin-home-day-breakdown" aria-label={title}>
    <h4><Icon aria-hidden="true" />{title}</h4>
    {visibleRows.length ? <ol>{visibleRows.map((row, index) => <li key={`${row.name}-${index}`}>
      {row.vehicles ? <details className="admin-home-vehicle-routes"><summary><span>{metricLabel(row.vehicles.length, 'vehículo', 'vehículos')}</span><small className="admin-home-route-total">{metricLabel(row.pageviews, 'página vista', 'páginas vistas')}</small></summary><ol>{row.vehicles.map((vehicle, vehicleIndex) => <li key={vehicle.name}><span>{vehicleRouteLabel(vehicle.name, vehicleIndex)}</span><small>{metricLabel(vehicle.visitors, 'visitante', 'visitantes')} · {metricLabel(vehicle.pageviews, 'vista', 'vistas')}</small></li>)}</ol></details> : <><span title={row.name}>{row.name}</span><small>{metricLabel(row.visitors, 'visitante', 'visitantes')} · {metricLabel(row.pageviews, 'página vista', 'páginas vistas')}</small></>}
    </li>)}</ol> : <p className="admin-home-day-empty">{emptyLabel}</p>}
  </section>;
}

export default function AdminAnalyticsDayDetails({ date, details, loading, error }) {
  const [sortBy, setSortBy] = useState('pageviews');
  const countriesRows = useMemo(() => (details?.countries || []).map(row => ({
    ...row,
    name: countryLabel(row.name),
  })), [details]);

  return <section className="admin-home-day-details" aria-labelledby="admin-home-day-title" aria-busy={loading}>
    <div className="admin-home-day-heading">
      <h3 id="admin-home-day-title">Detalle del {dateLabel(date)}</h3>
      <div className="admin-home-breakdown-sort"><AdminAnalyticsSelect label="Ordenar detalle" value={sortBy} onChange={setSortBy} options={[{ value: 'pageviews', label: 'Por páginas vistas' }, { value: 'visitors', label: 'Por visitantes' }]} /></div>
      {loading && <span role="status">Consultando…</span>}
    </div>
    {error || details?.status === 'unavailable' ? <p className="admin-home-day-message" role="status">No se pudo cargar el detalle de este día.</p> : null}
    {details?.status === 'connected' && <div className="admin-home-day-grid">
      <Breakdown sortBy={sortBy} title="Páginas visitadas" icon={BarChart3} rows={details.routes || []} formatName={routeLabel} emptyLabel="No se registraron páginas vistas este día." />
      <Breakdown sortBy={sortBy} title="Países" icon={Globe2} rows={countriesRows} emptyLabel="No hay ubicaciones para este día." />
    </div>}
  </section>;
}
