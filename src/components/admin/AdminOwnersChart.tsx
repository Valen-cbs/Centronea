import { getCachedUnassignedCars } from '../../services/carService.js';
import { vehiclePhotoUrls } from '../../lib/photoDisplayUrl.js';
import { useState } from 'react';
import { OWNER_GROUPS } from './carOwnerPresentation.js';
import AdminOwnerAssignment from './AdminOwnerAssignment.jsx';
import './admin-owners-chart.css';

export default function AdminOwnersChart({ owners }: { owners?: Record<string, number> | null }) {
  const [assignmentOpen, setAssignmentOpen] = useState(false);
  const unassignedCount = Math.max(0, Number(owners?.['Sin asignar']) || 0);
  const firstCover = unassignedCount > 0 ? getCachedUnassignedCars()?.[0]?.cover : undefined;
  const groups = OWNER_GROUPS.map(group => ({ ...group, count: Math.max(0, Number(owners?.[group.label]) || 0) }));
  const total = groups.reduce((sum, group) => sum + group.count, 0);
  const circumference = 2 * Math.PI * 70;
  let offset = 0;
  const segments = groups.filter(group => group.count > 0).map(group => {
    const length = group.count / total * circumference;
    const segment = { ...group, length, offset };
    offset += length;
    return segment;
  });
  return <section className="admin-home-panel admin-owners" aria-labelledby="admin-owners-title" aria-busy={!owners}>
    {firstCover && <link rel="preload" as="image" href={vehiclePhotoUrls.thumbnail(firstCover)} fetchPriority="low" />}
    <h2 id="admin-owners-title">Vehículos por propietario</h2>
    <p className="admin-owners-caption">Publicados, vendidos y papelera</p>
    {!owners ? <p className="admin-owners-caption">Esperando el resumen del inventario.</p> : <div className="admin-owners-body">
      <div role="img" aria-label={total ? `Distribución de ${total} vehículos por propietario. Detalle en la leyenda.` : 'Sin vehículos'} className="admin-owners-donut">
        <svg viewBox="0 0 180 180" aria-hidden="true" focusable="false">
          <circle className="admin-owners-track" cx="90" cy="90" r="70" />
          {segments.map(group => <circle key={group.label} cx="90" cy="90" r="70"
            stroke={group.color} strokeDasharray={`${Math.max(0, group.length - (segments.length > 1 ? 3 : 0))} ${circumference}`}
            strokeDashoffset={-group.offset} transform="rotate(-90 90 90)" />)}
        </svg>
        <div className="admin-owners-total"><strong>{total}</strong><span>{total === 1 ? 'vehículo' : 'vehículos'}</span></div>
      </div>
      <ul className="admin-owners-legend">{groups.map(group => <li key={group.label}>
        <div className="admin-owners-row">
          <span className="admin-owners-dot" style={{ background: group.color }} aria-hidden="true" />
          <span className="admin-owners-name">{group.label}</span>
          <span className="admin-owners-values"><strong>{group.count}</strong><small>{total ? Math.round(group.count / total * 100) : 0}%</small></span>
        </div>
        <div className="admin-owners-bar" aria-hidden="true"><span style={{ width: `${total ? group.count / total * 100 : 0}%`, background: group.color }} /></div>
      </li>)}</ul>
    </div>}
    {unassignedCount > 0 && <button type="button" className="admin-owners-assign touch-manipulation" onClick={() => setAssignmentOpen(true)}>
      Asignar propietarios
    </button>}
    {assignmentOpen && <AdminOwnerAssignment onClose={() => setAssignmentOpen(false)} />}
  </section>;
}
