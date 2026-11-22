import type { AutoCatalogItem } from '../../types/domain.js';
import { isSoldVehicle } from '../../../shared/vehiclePublication.js';
import type { AdminInventoryListProps, VehicleAction } from '../../types/adminInventory.js';
import { useId, useState } from 'react';
import FilterMenu from '../FilterMenu.jsx';
import { INVENTORY_SORT_OPTIONS } from '../../lib/adminInventoryNavigation.js';
import { RotateCcw, Trash2, Clock, AlertTriangle, SlidersHorizontal } from 'lucide-react';
import AdminVehicleSummary from './AdminVehicleSummary.jsx';
import Pagination from '../Pagination.jsx';
import SearchBar from '../SearchBar.jsx';

function getDaysRemaining(deletedAt: string | null | undefined, retentionDays = 30) {
  if (!deletedAt) return retentionDays;
  const deletedTime = new Date(deletedAt).getTime();
  if (Number.isNaN(deletedTime)) return retentionDays;
  const expireTime = deletedTime + retentionDays * 24 * 60 * 60 * 1000;
  const diffMs = expireTime - Date.now();
  const diffDays = Math.ceil(diffMs / (24 * 60 * 60 * 1000));
  return Math.max(0, diffDays);
}

function formatDeletedDate(deletedAt: string | null | undefined, compact = false) {
  if (!deletedAt) return compact ? 'Reciente' : 'Recientemente';
  try {
    const d = new Date(deletedAt);
    if (Number.isNaN(d.getTime())) return compact ? 'Reciente' : 'Recientemente';
    if (compact) {
      const day = String(d.getDate()).padStart(2, '0');
      const month = String(d.getMonth() + 1).padStart(2, '0');
      return `${day}/${month}`;
    }
    return d.toLocaleDateString('es-AR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    });
  } catch {
    return compact ? 'Reciente' : 'Recientemente';
  }
}

export default function AdminTrashTable({
  onOpenPhotos = null,
  autos = [],
  onRestore,
  onPermanentDelete,
  onEmptyTrash,
  saving = false,
  loading = false,
  searchValue = '',
  onSearch,
  pagination,
  onPageChange,
  showSearch = false,
  showResultCount = true,
  sortBy = 'published_desc',
  onSortChange,
}: AdminInventoryListProps & {
  onRestore?: VehicleAction;
  onPermanentDelete?: VehicleAction;
  onEmptyTrash?: () => void;
}) {
  const [filtersOpen, setFiltersOpen] = useState(false);
  const filtersId = useId();
  const totalAutos = pagination?.total ?? autos.length;
  const hasSearch = Boolean(searchValue.trim());
  const emptyTitle = hasSearch ? 'No encontramos autos en la papelera' : 'La papelera está vacía';
  const emptyDescription = hasSearch ? 'Probá con otra marca, modelo o año.' : 'No hay vehículos eliminados en este momento.';

  const retention = (auto: AutoCatalogItem, compact = false) => {
    const days = getDaysRemaining(auto.deleted_at);
    const soon = days <= 5;
    const Icon = soon ? AlertTriangle : Clock;
    return <span className={soon ? 'admin-retention-badge border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-500/20 dark:bg-amber-500/10 dark:text-amber-400' : 'admin-retention-badge border-slate-200 bg-slate-50 text-slate-500 dark:border-dm-700 dark:bg-dm-800 dark:text-dm-400'}><Icon className="h-3 w-3 shrink-0" />{days === 0 ? 'Purga inminente' : compact ? days + 'd restantes' : days + ' día' + (days === 1 ? '' : 's') + ' restante' + (days === 1 ? '' : 's')}</span>;
  };
  const actions = (auto: AutoCatalogItem, mobile = false) => (
    <div className={mobile ? 'admin-trash-actions' : 'flex flex-wrap items-center justify-end gap-2'}>
      <button type="button" onClick={() => onRestore?.(auto)} disabled={saving || loading} className="admin-trash-restore min-h-10 inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 dark:border-dm-700 bg-white dark:bg-dm-900 px-3 text-xs font-semibold text-slate-700 dark:text-dm-200 hover:bg-slate-50 dark:hover:bg-dm-800 disabled:opacity-50" title={isSoldVehicle(auto) ? 'Restaurar a Autos vendidos' : 'Restaurar al catálogo activo'}><RotateCcw className="h-3.5 w-3.5 shrink-0" />Restaurar</button>
      <button type="button" onClick={() => onPermanentDelete?.(auto)} disabled={saving || loading} className="min-h-10 inline-flex items-center justify-center gap-1.5 rounded-xl border border-rose-200 dark:border-rose-500/25 bg-rose-50/50 dark:bg-rose-500/5 px-3 text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-100 dark:hover:bg-rose-500/10 disabled:opacity-50" title="Eliminar permanentemente de la base de datos"><Trash2 className="h-3.5 w-3.5 shrink-0" />Eliminar</button>
    </div>
  );
  return (
    <section className="admin-inventory-list">
      <h2 className="sr-only">Papelera</h2>
      <div className="admin-list-toolbar admin-inventory-toolbar has-sort has-filter-toggle has-tab-count">
        {showResultCount && <span className="sr-only">{totalAutos} {totalAutos === 1 ? 'resultado' : 'resultados'}</span>}
        {showSearch && onSearch && <div className="admin-inventory-search">
          <SearchBar id="admin-trash-search" value={searchValue} onSearch={onSearch} label="Buscar autos" placeholderMobile="Buscar autos" placeholder="Buscar por marca, modelo, año..." variant="admin" />
        </div>}
        <button type="button" className="admin-inventory-filter-toggle touch-manipulation" aria-expanded={filtersOpen} aria-controls={filtersId} aria-label={filtersOpen ? 'Ocultar filtros' : 'Mostrar filtros'} onClick={() => setFiltersOpen(open => !open)}><SlidersHorizontal aria-hidden="true" /><span>Filtros</span>{sortBy !== 'published_desc' && <span className="admin-filter-active" aria-label="Filtros activos" />}</button>
        <div id={filtersId} hidden={!filtersOpen} className="admin-inventory-sort admin-inventory-filter-panel" role="group" aria-label="Ordenar papelera">
          <FilterMenu value={sortBy} options={INVENTORY_SORT_OPTIONS} onChange={onSortChange} label="Ordenar papelera" />
        </div>
      </div>
      {autos.length === 0 ? (
        <div className="px-5 py-14 text-center">
          <div className="mx-auto mb-4 flex h-11 w-11 items-center justify-center rounded-xl bg-slate-100 dark:bg-dm-800 text-slate-400"><Trash2 className="h-5 w-5" /></div>
          <h3 className="text-base font-semibold text-slate-900 dark:text-white">{emptyTitle}</h3>
          <p className="mt-2 text-sm text-slate-500 dark:text-dm-400">{emptyDescription}</p>
        </div>
      ) : (
        <>
          {['mobile', 'desktop'].map(layout => <div key={layout} className={`admin-trash-${layout} ${layout === 'mobile' ? 'lg:hidden' : 'hidden lg:block'}`}>
            <div className="admin-compact-list">{autos.map(auto => <article key={auto.id} className="admin-compact-row">
              <AdminVehicleSummary auto={auto} showCondition={false} onOpenPhotos={onOpenPhotos}><span className="admin-deleted-date" title={'Eliminado el ' + formatDeletedDate(auto.deleted_at)}>Eliminado: {formatDeletedDate(auto.deleted_at, layout === 'mobile')}</span>{retention(auto, layout === 'mobile')}</AdminVehicleSummary>
              {actions(auto, true)}
            </article>)}</div>
          </div>)}
        </>
      )}
      <Pagination
        page={pagination?.page ?? 1}
        totalPages={pagination?.totalPages ?? 1}
        hasMore={pagination?.hasMore}
        loading={loading || Boolean(saving)}
        onPageChange={onPageChange}
        variant="table"
      />
      {autos.length > 0 && onEmptyTrash && <button type="button" onClick={onEmptyTrash} disabled={saving || loading} className="admin-trash-empty touch-manipulation"><Trash2 size={15} aria-hidden="true" />Vaciar papelera</button>}
    </section>
  );
}
