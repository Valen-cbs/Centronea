import type { CSSProperties, ReactNode } from 'react';
import type { AutoCatalogItem } from '../../types/domain.js';
import AdminVehicleThumbnail from './AdminVehicleThumbnail.jsx';
import MileageDisplay from '../MileageDisplay.jsx';
import { formatPrice } from '../../lib/carNormalizer.js';
import './admin-vehicle-rows.css';
import './car-owner.css';
import { ownerPresentation } from './carOwnerPresentation.js';

export default function AdminVehicleSummary({ auto, children, showCondition = true, onOpenPhotos = null }: {
  auto: AutoCatalogItem;
  children?: ReactNode;
  showCondition?: boolean;
  onOpenPhotos?: ((auto: AutoCatalogItem) => void) | null;
}) {
  const owner = ownerPresentation(auto.propietario);
  const ownerLabel = auto.propietario === 'Otra entidad' && auto.propietario_entidad ? `Otra entidad: ${auto.propietario_entidad}` : owner.label;
  return <div className="admin-compact-summary">
    <AdminVehicleThumbnail auto={auto} onOpenPhotos={onOpenPhotos} />
    <div className="admin-compact-info">
      <p className="admin-vehicle-name">{auto.marca} {auto.modelo}</p>
      <div className="admin-compact-facts">
        {auto.anio && <span className="admin-compact-year">{auto.anio}</span>}
        <span className="admin-price">{auto.precio_ars ? `$ ${formatPrice(auto.precio_ars)} ARS` : auto.precio ? `US$ ${formatPrice(auto.precio)}` : 'Sin precio'}</span>
        {showCondition && auto.estado && <span className="admin-compact-condition">{auto.estado}</span>}
        <span className="admin-compact-mileage"><MileageDisplay value={auto.kilometros} estado={auto.estado} /></span>
        <span className="admin-owner-badge" style={{ '--owner-color': owner.color } as CSSProperties} aria-label={`Propietario: ${ownerLabel}`}>{ownerLabel}</span>
      </div>
      {children && <div className="admin-compact-status">{children}</div>}
    </div>
  </div>;
}
