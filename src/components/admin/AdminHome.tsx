import { usePendingExchangeRate } from '../../hooks/useAdminWork.js';
import { useEffect, useState } from 'react';
import { ArrowRight, BarChart3, Bot, CarFront, CircleCheck, DollarSign, FileText, LayoutGrid, Trash2, Warehouse } from 'lucide-react';
import { overviewEndpoint, fetchAdminAnalytics, getCachedAdminAnalytics } from '../../services/adminDataService.js';
import type { InventoryOverviewReader } from '../../services/adminDataService.js';
import { useConfig } from '../../contexts/ConfigContext.jsx';
import { subscribeToAdminInventory } from '../../services/adminInventoryEvents.js';
import AdminOwnersChart from './AdminOwnersChart.jsx';
import { prepareAdminPage } from '../../lib/adminPages.js';
import './admin-home.css';

const number = new Intl.NumberFormat('es-AR');
const currency = new Intl.NumberFormat('es-AR', { maximumFractionDigits: 2 });
const METRICS = [
  { key: 'total', label: 'Vehículos cargados', detail: 'Total de registros conservados', icon: Warehouse, view: undefined },
  { key: 'published', label: 'Autos publicados', detail: 'Disponibles en el catálogo', icon: CarFront, view: 'catalog' },
  { key: 'sold', label: 'Autos vendidos', detail: 'Archivo de ventas', icon: CircleCheck, view: 'sold' },
  { key: 'trash', label: 'En papelera', detail: 'Pendientes de eliminación', icon: Trash2, view: 'trash' },
] as const;

function previewCurve(points: { x: number; y: number }[]) {
  if (!points.length) return '';
  const slopes = points.slice(1).map((point, index) => (point.y - points[index].y) / (point.x - points[index].x));
  const tangents = points.map((_, index) => {
    if (index === 0) return slopes[0] || 0;
    if (index === points.length - 1) return slopes.at(-1) || 0;
    const before = slopes[index - 1];
    const after = slopes[index];
    return before * after > 0 ? 2 * before * after / (before + after) : 0;
  });
  // Monotone curves pass through each daily value without overshooting peaks.
  return points.reduce((path, point, index) => {
    if (index === 0) return `M ${point.x} ${point.y}`;
    const previous = points[index - 1];
    const step = (point.x - previous.x) / 3;
    return `${path} C ${previous.x + step} ${previous.y + step * tangents[index - 1]}, ${point.x - step} ${point.y - step * tangents[index]}, ${point.x} ${point.y}`;
  }, '');
}

function ActivityPreview({ onOpen }: { onOpen: () => void }) {
  const [analytics, setAnalytics] = useState(getCachedAdminAnalytics);
  const [loading, setLoading] = useState(() => !getCachedAdminAnalytics());
  useEffect(() => {
    let active = true;
    fetchAdminAnalytics()
      .then(data => { if (active) setAnalytics(data); })
      .catch(() => {})
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);
  const report = analytics?.vercel?.status === 'connected' ? analytics.vercel
    : analytics?.google?.status === 'connected' ? analytics.google : null;
  const values = [];
  if (report && analytics?.period?.end) {
    const end = new Date(`${analytics.period.end}T00:00:00Z`);
    const daily = new Map((report.daily || []).map(day => [day.date, day.pageviews || 0]));
    for (let offset = 6; offset >= 0; offset--) {
      const date = new Date(end);
      date.setUTCDate(date.getUTCDate() - offset);
      values.push(daily.get(date.toISOString().slice(0, 10)) || 0);
    }
  }
  const maximum = Math.max(1, ...values);
  const points = values.map((value, index) => ({ x: 8 + index * 44, y: 62 - value / maximum * 38 }));
  const curve = previewCurve(points);
  return <button type="button" className="admin-home-activity-preview touch-manipulation" aria-label="Ver actividad del sitio" onClick={onOpen}>
    <span className="admin-home-preview-heading"><span><BarChart3 aria-hidden="true" />Actividad del sitio</span><ArrowRight aria-hidden="true" /></span>
    <span className="admin-home-preview-body">
      <span className="admin-home-preview-stats"><strong>{report ? number.format(values.reduce((total, value) => total + value, 0)) : '—'}</strong><span>{loading ? 'Cargando actividad…' : report ? 'Páginas vistas' : 'Ver estadísticas'}<small>Últimos 7 días</small></span></span>
      {values.length > 0 && <span className="admin-home-preview-chart" aria-hidden="true">
        <svg viewBox="0 0 280 76" preserveAspectRatio="none">
          <defs><linearGradient id="admin-preview-fill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="currentColor" stopOpacity=".13" /><stop offset="100%" stopColor="currentColor" stopOpacity="0" /></linearGradient></defs>
          <path d={`${curve} L 272 68 L 8 68 Z`} fill="url(#admin-preview-fill)" />
          <path d={curve} fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
        </svg>
        <span className="admin-home-preview-dot" style={{ left: `${272 / 280 * 100}%`, top: `${points[points.length - 1].y / 76 * 100}%` }} />
      </span>}
    </span>
  </button>;
}

export default function AdminHome({ onViewChange, onOpenRateConfig, onNavigate, overview = overviewEndpoint }: {
  onViewChange: (view: string) => void; onOpenRateConfig: () => void; onNavigate: (path: string) => void;
  overview?: InventoryOverviewReader;
}) {
  const { usdToArsRate: configuredRate } = useConfig();
  const usdToArsRate = usePendingExchangeRate() ?? configuredRate;
  const [inventory, setInventory] = useState(() => overview.peek());
  const [inventoryError, setInventoryError] = useState(false);
  const validRate = Number.isFinite(Number(usdToArsRate)) && Number(usdToArsRate) > 0;

  useEffect(() => {
    let active = true;
    let requestVersion = 0;
    const loadInventory = (change: { action: string } = { action: 'revalidate' }) => {
      if (change.action !== 'revalidate') overview.invalidate();
      const version = ++requestVersion;
      overview.read().then(data => {
        if (!active || version !== requestVersion) return;
        setInventory(data);
        setInventoryError(false);
      }).catch(() => { if (active && version === requestVersion) setInventoryError(true); });
    };
    const unsubscribe = subscribeToAdminInventory(loadInventory);
    loadInventory();
    return () => { active = false; unsubscribe(); };
  }, [overview]);

  return <section className="admin-home" aria-label="Resumen general">
    {inventoryError && <p role="alert" className="admin-home-error">No se pudo cargar el resumen del inventario.</p>}
    <section className="admin-home-metrics" aria-label="Resumen del inventario" aria-busy={!inventory && !inventoryError}>
      {METRICS.map(({ key, label, icon: Icon, view }) => {
        const content = <><div className="admin-home-metric-top"><span className="admin-home-metric-icon"><Icon aria-hidden="true" /></span><span className="admin-home-metric-main"><span>{label}</span><strong>{inventory && Number.isFinite(inventory[key]) ? number.format(inventory[key]) : '—'}</strong></span></div></>;
        const className = `admin-home-metric admin-home-metric-${key}`;
        return view ? <button type="button" key={key} className={className} onClick={() => onViewChange(view)}>{content}</button> : <div key={key} className={className}>{content}</div>;
      })}
    </section>

    <AdminOwnersChart owners={inventory?.owners} />
    <div className="admin-home-columns">
      <div className="admin-home-side">
        <div className="admin-home-overview">
        <ActivityPreview onOpen={() => onNavigate('/admin/actividad')} />
        <button type="button" className="admin-home-panel admin-home-rate admin-home-activity-preview touch-manipulation" aria-label="Actualizar cotización" onClick={onOpenRateConfig}>
          <span className="admin-home-preview-heading"><span><DollarSign aria-hidden="true" />Cotización del dólar</span><ArrowRight aria-hidden="true" /></span>
          <span className="admin-home-preview-body"><span className="admin-home-preview-stats"><strong>{validRate ? `$ ${currency.format(Number(usdToArsRate))}` : 'Sin configurar'}{validRate && <small className="admin-home-rate-currency">ARS</small>}</strong><span>Por 1 USD</span></span></span>
        </button>
        </div>
        <section className="admin-home-panel admin-home-shortcuts" aria-labelledby="admin-shortcuts-title"><div className="admin-home-panel-heading"><span className="admin-home-heading-icon"><LayoutGrid aria-hidden="true" /></span><h2 id="admin-shortcuts-title">Accesos rápidos</h2></div>
          {[{ title: 'Carrusel de portada', description: 'Destacados y ciclos', icon: LayoutGrid, color: 'gold', path: '/admin/carrusel' }, { title: 'CentroAI', description: 'Tu asesor virtual', icon: Bot, color: 'blue', path: '/admin/asesor' }, { title: 'Informes', description: 'Resumen administrativo', icon: FileText, color: 'violet', path: '/admin/report' }].map(({ title, description, icon: Icon, color, path }) => <button key={path} type="button" className="touch-manipulation" onPointerEnter={() => prepareAdminPage(path)} onFocus={() => prepareAdminPage(path)} onPointerDown={() => prepareAdminPage(path)} onClick={() => onNavigate(path)}><span className={`admin-home-shortcut-icon is-${color}`}><Icon aria-hidden="true" /></span><span className="admin-home-shortcut-copy"><strong>{title}</strong><small>{description}</small></span><ArrowRight aria-hidden="true" /></button>)}
        </section>
      </div>
    </div>
  </section>;
}
