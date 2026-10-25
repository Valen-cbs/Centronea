import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, BarChart3, Bot, CarFront, CircleCheck, DollarSign, ExternalLink, Eye, FileText, LayoutGrid, Trash2, UsersRound, Warehouse } from 'lucide-react';
import { api } from '../../lib/apiClient.js';
import { useConfig } from '../../contexts/ConfigContext.jsx';
import { subscribeToAdminInventory } from '../../services/adminInventoryEvents.js';
import AdminAnalyticsTabs, { readAnalyticsOrder } from './AdminAnalyticsTabs.jsx';
import AdminAnalyticsDayDetails from './AdminAnalyticsDayDetails.jsx';
import AdminAnalyticsSelect from './AdminAnalyticsSelect.jsx';
import './admin-home.css';

const number = new Intl.NumberFormat('es-AR');
const currency = new Intl.NumberFormat('es-AR', { maximumFractionDigits: 2 });
const METRICS = [
  { key: 'total', label: 'Vehículos cargados', detail: 'Total de registros conservados', icon: Warehouse },
  { key: 'published', label: 'Autos publicados', detail: 'Disponibles en el catálogo', icon: CarFront, view: 'catalog' },
  { key: 'sold', label: 'Autos vendidos', detail: 'Archivo de ventas', icon: CircleCheck, view: 'sold' },
  { key: 'trash', label: 'En papelera', detail: 'Pendientes de eliminación', icon: Trash2, view: 'trash' },
];

function providerUrl(provider) {
  const fallback = provider === 'google' ? 'https://analytics.google.com/' : 'https://vercel.com/dashboard';
  const configured = provider === 'google' ? import.meta.env.VITE_GA4_DASHBOARD_URL : import.meta.env.VITE_VERCEL_ANALYTICS_URL;
  try {
    const url = new URL(configured || fallback);
    const host = provider === 'google' ? 'analytics.google.com' : 'vercel.com';
    return url.protocol === 'https:' && url.hostname === host ? url.href : fallback;
  } catch { return fallback; }
}

function dateKey(date) { return date.toISOString().slice(0, 10); }
function dateText(date) { return date.split('-').slice(1).reverse().concat(date.split('-')[0]).join('/'); }
function rangeBuckets(daily, period, granularity) {
  const values = new Map((daily || []).map(item => [item.date, item]));
  const start = new Date(`${period.start}T00:00:00Z`);
  const end = new Date(`${period.end}T00:00:00Z`);
  const buckets = new Map();
  for (const date = new Date(start); date <= end; date.setUTCDate(date.getUTCDate() + 1)) {
    const key = dateKey(date);
    const bucketDate = new Date(date);
    if (granularity === 'week') bucketDate.setUTCDate(bucketDate.getUTCDate() - ((bucketDate.getUTCDay() + 6) % 7));
    if (granularity === 'month') bucketDate.setUTCDate(1);
    const bucketKey = dateKey(bucketDate);
    const bucket = buckets.get(bucketKey) || { date: bucketKey, labelStart: key, end: key, visitors: 0, pageviews: 0 };
    const item = values.get(key);
    bucket.visitors += item?.visitors || 0;
    bucket.pageviews += item?.pageviews || 0;
    bucket.end = key;
    buckets.set(bucketKey, bucket);
  }
  return [...buckets.values()];
}

function TrafficChart({ daily, period, selectedDate, onSelectDate, metric = 'visitors', granularity, onGranularityChange, onMetricChange }) {
  const chartScrollRef = useRef(null);
  const buckets = useMemo(() => rangeBuckets(daily, period, granularity), [daily, period, granularity]);
  const width = Math.max(320, buckets.length * 48);
  useEffect(() => {
    const chart = chartScrollRef.current;
    if (chart) chart.scrollLeft = chart.scrollWidth;
  }, [buckets.length]);
  const max = Math.max(1, ...buckets.map(bucket => bucket[metric]));
  const selected = buckets.find(bucket => bucket.date === selectedDate);
  const title = metric === 'visitors'
    ? granularity === 'day' ? 'Visitantes por día' : 'Visitantes diarios acumulados'
    : 'Páginas vistas';
  const height = 160;
  const points = buckets.map((bucket, index) => ({
    ...bucket,
    x: buckets.length < 2 ? width / 2 : 20 + index * (width - 40) / (buckets.length - 1),
    y: height - 20 - bucket[metric] / max * (height - 42),
  }));
  const line = points.map(point => `${point.x},${point.y}`).join(' ');
  const area = points.length ? `${points[0].x},${height} ${line} ${points.at(-1).x},${height}` : '';
  return <div className="admin-home-chart">
    <div className="admin-home-chart-heading"><strong>{title}</strong><div className="admin-home-traffic-controls">{onMetricChange && <AdminAnalyticsSelect label="Métrica del gráfico" value={metric} onChange={onMetricChange} options={[{ value: 'visitors', label: 'Visitantes' }, { value: 'pageviews', label: 'Páginas vistas' }]} />}<AdminAnalyticsSelect label="Agrupar actividad" value={granularity} onChange={onGranularityChange} options={[{ value: 'day', label: 'Por día' }, { value: 'week', label: 'Por semana' }, { value: 'month', label: 'Por mes' }]} /></div></div>
    <div className="admin-home-chart-scroll" ref={chartScrollRef} role="group" aria-label={`${title}, agrupado por ${granularity === 'day' ? 'día' : granularity === 'week' ? 'semana' : 'mes'}`}>
      <div className="admin-home-chart-canvas" style={{ '--admin-chart-min-width': `${width}px` }}>
        <div className="admin-home-chart-plot">
          <svg viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none" aria-hidden="true" className="admin-home-chart-svg">
            <defs><linearGradient id="admin-traffic-fill" x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stopColor="currentColor" stopOpacity=".27"/><stop offset="100%" stopColor="currentColor" stopOpacity=".015"/></linearGradient></defs>
            {[0, .25, .5, .75, 1].map(level => <line key={level} x1="0" x2={width} y1={height - 20 - (height - 42) * level} y2={height - 20 - (height - 42) * level} className="admin-home-chart-gridline"/>)}
            {points.length > 1 && <polygon points={area} fill="url(#admin-traffic-fill)"/>}
            {points.length > 1 && <polyline points={line} className="admin-home-chart-line"/>}
          </svg>
          <div className="admin-home-chart-points">
            {points.map(point => <button key={point.date} type="button" className={`admin-home-chart-point${point.date === selectedDate ? ' is-selected' : ''}`} style={{ left: `${point.x / width * 100}%`, top: `${point.y / height * 100}%` }} aria-label={`${point.labelStart}${point.end !== point.labelStart ? ` al ${point.end}` : ''}: ${number.format(point.visitors)} visitantes diarios acumulados, ${number.format(point.pageviews)} páginas vistas`} aria-pressed={point.date === selectedDate} title={`${dateText(point.labelStart)}${point.end !== point.labelStart ? `–${dateText(point.end)}` : ''} · ${number.format(point[metric])} ${metric === 'visitors' ? 'visitantes diarios acumulados' : 'páginas vistas'}`} onClick={() => onSelectDate(point.labelStart)} />)}
          </div>
        </div>
        <div className="admin-home-chart-dates" aria-hidden="true">{points.map(point => <span key={point.date} style={{ left: `${point.x / width * 100}%` }}>{point.labelStart.split('-').slice(1).reverse().join('/')}</span>)}</div>
      </div>
    </div>
    <div className="admin-home-chart-labels"><span>{dateText(period.start)}</span><strong>{selected ? `${dateText(selected.labelStart)}${selected.end !== selected.labelStart ? `–${dateText(selected.end)}` : ''} · ${number.format(selected[metric])} ${metric === 'visitors' ? 'visitantes' : 'páginas'}` : 'Todo el período'}</strong><span>{dateText(period.end)}</span></div>
  </div>;
}

export default function AdminHome({ onViewChange, onOpenRateConfig, onNavigate }) {
  const { usdToArsRate } = useConfig();
  const [inventory, setInventory] = useState(null);
  const [inventoryError, setInventoryError] = useState(false);
  const [analytics, setAnalytics] = useState(null);
  const [analyticsError, setAnalyticsError] = useState(false);
  const [selectedDate, setSelectedDate] = useState('');
  const [granularity, setGranularity] = useState('day');
  const [trafficMetric, setTrafficMetric] = useState('visitors');
  const [dayDetails, setDayDetails] = useState(null);
  const [dayDetailsLoading, setDayDetailsLoading] = useState(false);
  const [dayDetailsError, setDayDetailsError] = useState(false);
  const [provider, setProvider] = useState(() => readAnalyticsOrder()[0]);

  const report = analytics?.[provider];
  const connected = report?.status === 'connected';
  const validRate = Number.isFinite(Number(usdToArsRate)) && Number(usdToArsRate) > 0;
  const buckets = useMemo(() => analytics?.period ? rangeBuckets(report?.daily, analytics.period, granularity) : [], [report?.daily, analytics?.period, granularity]);
  const selectedBucket = buckets.find(bucket => bucket.date === selectedDate || (bucket.labelStart <= selectedDate && bucket.end >= selectedDate));
  const selectedIndex = buckets.indexOf(selectedBucket);
  const previousBucket = selectedIndex > 0 ? buckets[selectedIndex - 1] : null;
  const scoped = provider === 'vercel' && selectedBucket ? selectedBucket : report;
  const selectedRange = selectedBucket ? `${dateText(selectedBucket.labelStart)}${selectedBucket.end !== selectedBucket.labelStart ? `–${dateText(selectedBucket.end)}` : ''}` : analytics?.period ? `${dateText(analytics.period.start)}–${dateText(analytics.period.end)}` : '';
  const daysIn = bucket => (Date.parse(bucket.end) - Date.parse(bucket.labelStart)) / 86400000 + 1;
  const canCompare = previousBucket && daysIn(previousBucket) === daysIn(selectedBucket);
  const previousValue = previousBucket?.[trafficMetric];
  const change = canCompare && previousValue > 0 ? (selectedBucket[trafficMetric] - previousValue) / previousValue * 100 : null;
  const dailyBuckets = useMemo(() => analytics?.period ? rangeBuckets(report?.daily, analytics.period, 'day') : [], [report?.daily, analytics?.period]);
  const scopedDays = selectedBucket ? dailyBuckets.filter(day => day.date >= selectedBucket.labelStart && day.date <= selectedBucket.end) : dailyBuckets;
  const peak = scopedDays.reduce((best, day) => !best || day[trafficMetric] > best[trafficMetric] ? day : best, null);
  const dailyAverage = scopedDays.length ? scopedDays.reduce((sum, day) => sum + day[trafficMetric], 0) / scopedDays.length : 0;


  useEffect(() => {
    let active = true;
    let requestVersion = 0;
    const loadInventory = () => {
      const version = ++requestVersion;
      api.get('/api/config', { scope: 'admin', view: 'overview' }).then(data => {
        if (!active || version !== requestVersion) return;
        setInventory(data);
        setInventoryError(false);
      }).catch(() => { if (active && version === requestVersion) setInventoryError(true); });
    };
    const unsubscribe = subscribeToAdminInventory(loadInventory);
    loadInventory();
    return () => { active = false; unsubscribe(); };
  }, []);

  useEffect(() => {
    let active = true;
    api.get('/api/config', { scope: 'admin', view: 'analytics' }).then(data => {
      if (active) {
        setAnalytics(data);
        setSelectedDate(data.period.end);
      }
    }).catch(() => { if (active) setAnalyticsError(true); });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (provider !== 'vercel' || granularity !== 'day' || !selectedDate || analytics?.vercel?.status !== 'connected') {
      setDayDetails(null);
      setDayDetailsLoading(false);
      setDayDetailsError(false);
      return undefined;
    }
    let active = true;
    setDayDetails(null);
    setDayDetailsLoading(true);
    setDayDetailsError(false);
    api.get('/api/config', { scope: 'admin', view: 'analytics-day', date: selectedDate })
      .then(data => {
        if (!active) return;
        setDayDetails(data);
        setDayDetailsError(data.status === 'unavailable' || data.status === 'invalid_date');
      })
      .catch(() => { if (active) setDayDetailsError(true); })
      .finally(() => { if (active) setDayDetailsLoading(false); });
    return () => { active = false; };
  }, [analytics?.vercel?.status, provider, selectedDate, granularity]);

  return <section className="admin-home" aria-label="Resumen general">
    {inventoryError && <p role="alert" className="admin-home-error">No se pudo cargar el resumen del inventario.</p>}
    <section className="admin-home-metrics" aria-label="Resumen del inventario" aria-busy={!inventory && !inventoryError}>
      {METRICS.map(({ key, label, detail, icon: Icon, view }) => {
        const content = <><div className="admin-home-metric-top"><span className="admin-home-metric-icon"><Icon aria-hidden="true" /></span><span className="admin-home-metric-main"><span>{label}</span><strong>{inventory && Number.isFinite(inventory[key]) ? number.format(inventory[key]) : '—'}</strong></span></div><div className="admin-home-metric-bottom"><span>{detail}</span>{view && <span className="admin-home-metric-arrow"><ArrowRight aria-hidden="true" /></span>}</div></>;
        const className = `admin-home-metric admin-home-metric-${key}`;
        return view ? <button type="button" key={key} className={className} onClick={() => onViewChange(view)}>{content}</button> : <div key={key} className={className}>{content}</div>;
      })}
    </section>

    <div className="admin-home-columns">
      <section className="admin-home-panel admin-home-analytics" aria-labelledby="admin-traffic-title">
        <div className="admin-home-analytics-heading"><div className="admin-home-panel-heading"><span className="admin-home-heading-icon"><BarChart3 aria-hidden="true" /></span><h2 id="admin-traffic-title">Actividad del sitio</h2></div><AdminAnalyticsTabs provider={provider} onSelect={setProvider} /></div>
        <div role="tabpanel" id="analytics-panel" aria-labelledby={`analytics-tab-${provider}`} aria-busy={!analytics && !analyticsError}>
          <div className="admin-home-traffic-totals"><div><span className="admin-home-traffic-icon"><UsersRound aria-hidden="true" /></span><span className="admin-home-traffic-label">{provider === 'google' ? 'Usuarios totales' : selectedBucket && granularity !== 'day' ? 'Visitantes · suma diaria' : 'Visitantes únicos'}</span><strong>{connected ? number.format(scoped.visitors) : '—'}</strong></div><div><span className="admin-home-traffic-icon"><Eye aria-hidden="true" /></span><span className="admin-home-traffic-label">Páginas vistas</span><strong>{connected ? number.format(scoped.pageviews) : '—'}</strong></div>{!connected && (analytics || analyticsError) && <p className="admin-home-status" role="status">{report?.status === 'not_configured' ? 'Por conectar' : 'Sin conexión'}</p>}</div>
          {connected ? <>
            {provider === 'vercel' && <div className="admin-home-traffic-scope"><span>{selectedRange}</span><button type="button" onClick={() => setSelectedDate('')} disabled={!selectedBucket}>Todo el período</button></div>}
            <TrafficChart daily={report.daily} period={analytics.period} selectedDate={selectedBucket?.date || ''} onSelectDate={setSelectedDate} metric={provider === 'vercel' ? trafficMetric : 'pageviews'} granularity={granularity} onGranularityChange={setGranularity} onMetricChange={provider === 'vercel' ? setTrafficMetric : undefined} />
            {provider === 'vercel' && <dl className="admin-home-traffic-insights">
              <div><dt>Páginas / visitante{selectedBucket && granularity !== 'day' ? ' diario' : ''}</dt><dd>{scoped.visitors > 0 ? currency.format(scoped.pageviews / scoped.visitors) : '—'}</dd></div>
              <div><dt>Promedio diario</dt><dd>{currency.format(dailyAverage)}</dd></div>
              <div><dt>Pico diario</dt><dd>{peak ? number.format(peak[trafficMetric]) : '—'}<small>{peak && peak[trafficMetric] > 0 ? dateText(peak.date) : '—'}</small></dd></div>
              <div><dt>Vs. {granularity === 'day' ? 'día' : granularity === 'week' ? 'semana' : 'mes'} anterior</dt><dd>{change === null ? canCompare && previousValue === 0 && selectedBucket[trafficMetric] === 0 ? '0%' : '—' : `${change > 0 ? '+' : ''}${currency.format(change)}%`}<small>{canCompare ? number.format(previousValue) : '—'}</small></dd></div>
            </dl>}
            {provider === 'vercel' && granularity === 'day'  && selectedDate && <AdminAnalyticsDayDetails date={selectedDate} details={dayDetails} loading={dayDetailsLoading} error={dayDetailsError} />}
          </> : <div className="admin-home-analytics-empty" aria-live="polite"><span className="admin-home-empty-icon"><BarChart3 aria-hidden="true" /></span><h3>{!analytics && !analyticsError ? 'Consultando la actividad…' : report?.status === 'not_configured' ? 'Conectá las métricas de tu sitio' : 'No pudimos consultar las métricas'}</h3><p>{!analytics && !analyticsError ? 'Las visitas se cargan de forma independiente del inventario.' : report?.status === 'not_configured' ? 'Falta habilitar el acceso de lectura a esta cuenta para ver visitas y tendencias acá.' : 'Revisá el acceso del proveedor o reintentá en unos minutos.'}</p></div>}
          <div className="admin-home-analytics-footer"><span>{provider === 'google' ? 'Google Analytics 4 · zona horaria de la propiedad' : 'Vercel Web Analytics · producción · UTC'}</span><a href={providerUrl(provider)} target="_blank" rel="noopener noreferrer">Abrir {provider === 'google' ? 'Google Analytics' : 'Vercel'}<ExternalLink aria-hidden="true" /></a></div>
        </div>
      </section>

      <div className="admin-home-side">
        <section className="admin-home-panel admin-home-rate" aria-labelledby="admin-rate-title">
          <div className="admin-home-panel-heading"><h2 id="admin-rate-title">Cotización del dólar</h2><span className="admin-home-rate-icon"><DollarSign aria-hidden="true" /></span></div>
          <p className="admin-home-rate-label">1 USD equivale a</p><p className="admin-home-rate-value">{validRate ? `$ ${currency.format(Number(usdToArsRate))}` : 'Sin configurar'}{validRate && <span>ARS</span>}</p>
          <p className="admin-home-rate-note">Referencia de la agencia para los precios del catálogo.</p>
          <button type="button" className="btn-secondary" onClick={onOpenRateConfig}>Actualizar cotización<ArrowRight className="h-3.5 w-3.5" /></button>
        </section>
        <section className="admin-home-panel admin-home-shortcuts" aria-labelledby="admin-shortcuts-title"><div className="admin-home-panel-heading"><span className="admin-home-heading-icon"><LayoutGrid aria-hidden="true" /></span><h2 id="admin-shortcuts-title">Accesos rápidos</h2></div>
          {[{ title: 'Carrusel de portada', description: 'Destacados y ciclos', icon: LayoutGrid, color: 'gold', path: '/admin/carrusel' }, { title: 'CentroAI', description: 'Tu asesor virtual', icon: Bot, color: 'blue', path: '/admin/asesor' }, { title: 'Informes', description: 'Resumen administrativo', icon: FileText, color: 'violet', path: '/admin/report' }].map(({ title, description, icon: Icon, color, path }) => <button key={path} type="button" onClick={() => onNavigate(path)}><span className={`admin-home-shortcut-icon is-${color}`}><Icon aria-hidden="true" /></span><span className="admin-home-shortcut-copy"><strong>{title}</strong><small>{description}</small></span><ArrowRight aria-hidden="true" /></button>)}
        </section>
      </div>
    </div>
  </section>;
}
