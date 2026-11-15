import { OWNER_GROUPS } from './carOwnerPresentation.js';
import './admin-owners-chart.css';

export default function AdminOwnersChart({ owners }) {
  const groups = OWNER_GROUPS.map(group => ({ ...group, count: Number(owners?.[group.label]) || 0 }));
  const total = groups.reduce((sum, group) => sum + group.count, 0);
  let offset = 0;
  const stops = groups.map(group => {
    const start = offset;
    offset += total ? group.count / total * 100 : 0;
    return `${group.color} ${start}% ${offset}%`;
  });
  return <section className="admin-home-panel admin-owners" aria-labelledby="admin-owners-title" aria-busy={!owners}>
    <h2 id="admin-owners-title">Vehículos por propietario</h2>
    <p className="admin-owners-caption">Publicados, vendidos y papelera</p>
    {!owners ? <p className="admin-owners-caption">Esperando el resumen del inventario.</p> : <div className="admin-owners-body">
      <div role="img" aria-label={total ? `Distribución de ${total} vehículos por propietario. Detalle en la leyenda.` : 'Sin vehículos'} className="admin-owners-pie" style={{ background: total ? `conic-gradient(${stops.join(', ')})` : 'var(--home-soft)' }} />
      <ul className="admin-owners-legend">{groups.map(group => <li key={group.label}>
        <span className="admin-owners-dot" style={{ background: group.color }} aria-hidden="true" />
        <span className="admin-owners-name">{group.label}</span>
        <span className="admin-owners-values"><strong>{group.count}</strong><small>{total ? Math.round(group.count / total * 100) : 0}%</small></span>
      </li>)}</ul>
    </div>}
  </section>;
}
