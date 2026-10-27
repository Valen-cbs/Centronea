import AdminVehicleThumbnail from './AdminVehicleThumbnail.jsx';
import MileageDisplay from '../MileageDisplay.jsx';
import { formatPrice } from '../../lib/carNormalizer.js';
import './admin-vehicle-rows.css';

export default function AdminVehicleSummary({ auto, children, showCondition = true }) {
  return <div className="admin-compact-summary">
    <AdminVehicleThumbnail auto={auto} />
    <div className="admin-compact-info">
      <p className="admin-vehicle-name">{auto.marca} {auto.modelo} <span className="admin-compact-year">({auto.anio || '—'})</span></p>
      <div className="admin-compact-facts">
        <span className="admin-price">{auto.precio_ars ? `$ ${formatPrice(auto.precio_ars)} ARS` : auto.precio ? `US$ ${formatPrice(auto.precio)}` : 'Sin precio'}</span>
        {showCondition && auto.estado && <span className="admin-compact-condition">{auto.estado}</span>}
        <span className="admin-compact-mileage"><MileageDisplay value={auto.kilometros} estado={auto.estado} /></span>
      </div>
      {children && <div className="admin-compact-status">{children}</div>}
    </div>
  </div>;
}
