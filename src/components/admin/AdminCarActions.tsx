import type { AutoCatalogItem } from '../../types/domain.js';
import type { VehicleAction } from '../../types/adminInventory.js';
import { prepareAdminPage } from '../../lib/adminPages.js';

export default function AdminCarActions({ auto, onEdit, onDelete, onMarkSold, onUnmarkSold, isSold = false, disabled = false }: {
  auto: AutoCatalogItem;
  onEdit?: VehicleAction;
  onDelete?: VehicleAction;
  onMarkSold?: VehicleAction;
  onUnmarkSold?: VehicleAction;
  isSold?: boolean;
  disabled?: boolean;
}) {
  const base = 'inline-flex min-h-[38px] items-center justify-center rounded-xl border px-2 sm:px-3 text-[11px] sm:text-xs font-semibold transition touch-manipulation shrink-0 disabled:opacity-50 cursor-pointer';
  return (
    <div className="admin-vehicle-actions">
      <button type="button" disabled={disabled} onPointerEnter={() => prepareAdminPage(`/admin/editar/${auto.id}`)} onFocus={() => prepareAdminPage(`/admin/editar/${auto.id}`)} onPointerDown={() => prepareAdminPage(`/admin/editar/${auto.id}`)} onClick={() => onEdit?.(auto)} className={`${base} border-slate-200 dark:border-dm-700 bg-white dark:bg-dm-900 text-slate-700 dark:text-dm-200 hover:bg-slate-50 dark:hover:bg-dm-800`}>
        Editar
      </button>
      {(isSold ? onUnmarkSold : onMarkSold) && (
        <button type="button" disabled={disabled} onClick={() => (isSold ? onUnmarkSold : onMarkSold)?.(auto)} className={`${base} border-accent-500/25 bg-accent-500/5 text-accent-700 dark:text-accent-400 hover:bg-accent-500/10`}>
          {isSold ? 'Volver al catálogo' : 'Marcar vendido'}
        </button>
      )}
      <button type="button" disabled={disabled} onClick={() => onDelete?.(auto)} className={`${base} border-rose-200 dark:border-rose-500/30 bg-rose-50/50 dark:bg-rose-500/10 text-rose-600 dark:text-rose-400 hover:bg-rose-100 dark:hover:bg-rose-500/20`}>
        Eliminar
      </button>
    </div>
  );
}
