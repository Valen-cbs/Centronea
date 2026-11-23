import type { AutoCatalogItem } from '../../types/domain.js';
import type { AdminInventoryListProps, VehicleAction } from '../../types/adminInventory.js';
import AdminVehicleSummary from './AdminVehicleSummary.jsx';
import Pagination from '../Pagination.jsx';
import SearchBar from '../SearchBar.jsx';
import AdminCarActions from './AdminCarActions.jsx';
import InventoryOrder from './InventoryOrder.jsx';

function SoldDate({ value }: { value?: string | null }) {
  const date = value ? new Date(value) : null;
  if (!date || Number.isNaN(date.getTime())) {
    return <span className="admin-sold-date">Vendido · Sin fecha</span>;
  }
  const label = date.toLocaleDateString('es-AR', {
    day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'America/Argentina/Cordoba',
  });
  return <span className="admin-sold-date">Vendido · <time dateTime={date.toISOString()}>{label}</time></span>;
}


export default function AdminTable({
  autos = [], onEdit, onDelete, saving, loading = false, searchValue = '', onSearch,
  sortBy = 'published_desc', onSortChange,
  pagination, onPageChange, onMarkSold, onUnmarkSold, isSold = false, showSearch = true, showResultCount = true,
  onOpenPhotos = null,
}: AdminInventoryListProps & {
  onEdit?: VehicleAction;
  onDelete?: VehicleAction;
  onMarkSold?: VehicleAction;
  onUnmarkSold?: VehicleAction;
  isSold?: boolean;
}) {
  const sortLabel = isSold ? 'Ordenar vendidos' : 'Ordenar publicados';
  const totalAutos = pagination?.total ?? autos.length;
  const hasSearch = Boolean(searchValue.trim());
  const title = isSold ? 'Autos vendidos' : 'Autos publicados';
  const emptyTitle = hasSearch ? 'No encontramos autos' : isSold ? 'Aún no hay autos vendidos' : 'Aún no hay autos publicados';
  const emptyDescription = hasSearch ? 'Probá con otra marca, modelo o año.' : isSold
    ? 'Los vehículos que marques como vendidos se conservarán acá con su ficha y sus fotos.'
    : 'Publicá el primer vehículo desde Nuevo vehículo para que aparezca en el catálogo público.';
  const actions = (auto: AutoCatalogItem) => <AdminCarActions auto={auto} onEdit={onEdit} onDelete={onDelete} onMarkSold={onMarkSold} onUnmarkSold={onUnmarkSold} isSold={isSold} disabled={loading || Boolean(saving)} />;
  return (
    <section className="admin-inventory-list">
      <div className={`admin-list-toolbar admin-inventory-toolbar has-sort${showResultCount ? "" : " has-tab-count"}`}>
        {!showResultCount && <h2 className="sr-only">{title}</h2>}
        {showResultCount && <div className="admin-list-title">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-slate-900 dark:text-white">{title}</h2>
              <span className="text-xs text-slate-500 dark:text-dm-400">{totalAutos} {totalAutos === 1 ? 'resultado' : 'resultados'}</span>
            </div>
          </div>
        </div>}
        {showSearch && <div className="admin-inventory-search"><SearchBar id="admin-auto-search" value={searchValue} onSearch={onSearch} label="Buscar autos" placeholderMobile="Buscar autos" placeholder="Buscar por marca, modelo, año..." variant="admin" /></div>}
        <InventoryOrder value={sortBy} onChange={onSortChange} label={sortLabel} />
      </div>
      {autos.length === 0 ? (
        <div className="px-6 py-14 text-center">
          <p className="font-semibold text-slate-900 dark:text-white">{emptyTitle}</p>
          <p className="mt-2 mx-auto max-w-md text-sm text-slate-500 dark:text-dm-400">{emptyDescription}</p>
        </div>
      ) : (
        <>
          {['mobile', 'desktop'].map(layout => <div key={layout} className={`admin-table-${layout} ${layout === 'mobile' ? 'lg:hidden' : 'hidden lg:block'}`}>
            <div className="admin-compact-list">{autos.map(auto => <article key={auto.id} className="admin-compact-row">
              <AdminVehicleSummary auto={auto} showCondition={false} onOpenPhotos={onOpenPhotos}>{isSold && <SoldDate value={auto.sold_at} />}</AdminVehicleSummary>
              {actions(auto)}
            </article>)}</div>
          </div>)}
        </>
      )}
      <Pagination page={pagination?.page ?? 1} totalPages={pagination?.totalPages ?? 1} hasMore={pagination?.hasMore} loading={loading || Boolean(saving)} onPageChange={onPageChange} variant="table" />
    </section>
  );
}
