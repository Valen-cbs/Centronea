import MileageDisplay from '../MileageDisplay.jsx';
import AdminVehicleThumbnail from './AdminVehicleThumbnail.jsx';
import Pagination from '../Pagination.jsx';
import PriceDisplay from '../PriceDisplay.jsx';
import SearchBar from '../SearchBar.jsx';
import AdminCarActions from './AdminCarActions.jsx';
import { ArrowDown, ArrowUp } from 'lucide-react';

function SoldDate({ value }) {
  const date = value ? new Date(value) : null;
  if (!date || Number.isNaN(date.getTime())) {
    return <span className="admin-sold-date">Vendido · Sin fecha</span>;
  }
  const label = date.toLocaleDateString('es-AR', {
    day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'America/Argentina/Cordoba',
  });
  return <span className="admin-sold-date">Vendido · <time dateTime={date.toISOString()}>{label}</time></span>;
}

const ADMIN_SORT_OPTIONS = [
  { value: 'published', label: 'Actualización', accessibleLabel: 'Última actualización' },
  { value: 'created', label: 'Carga', accessibleLabel: 'Fecha de carga' },
];

export default function AdminTable({
  autos = [], onEdit, onDelete, saving, loading = false, searchValue = '', onSearch,
  sortBy = 'published_desc', onSortChange,
  pagination, onPageChange, onMarkSold, onUnmarkSold, isSold = false, showSearch = true,
}) {
  const totalAutos = pagination?.total ?? autos.length;
  const ascending = sortBy.endsWith('_asc');
  const sortField = sortBy.startsWith('created_') ? 'created' : 'published';
  const SortDirection = ascending ? ArrowUp : ArrowDown;
  const hasSearch = Boolean(searchValue.trim());
  const title = isSold ? 'Autos vendidos' : 'Autos publicados';
  const emptyTitle = hasSearch ? 'No encontramos autos' : isSold ? 'Aún no hay autos vendidos' : 'Aún no hay autos publicados';
  const emptyDescription = hasSearch ? 'Probá con otra marca, modelo o año.' : isSold
    ? 'Los vehículos que marques como vendidos se conservarán acá con su ficha y sus fotos.'
    : 'Publicá el primer vehículo desde Nuevo vehículo para que aparezca en el catálogo público.';
  const actions = auto => <AdminCarActions auto={auto} onEdit={onEdit} onDelete={onDelete} onMarkSold={onMarkSold} onUnmarkSold={onUnmarkSold} isSold={isSold} disabled={loading || Boolean(saving)} />;
  const photo = auto => <AdminVehicleThumbnail auto={auto} />;
  return (
    <section className="admin-inventory-list">
      <div className={'admin-list-toolbar admin-inventory-toolbar' + (!isSold ? ' has-sort' : '')}>
        <div className="admin-list-title">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-slate-900 dark:text-white">{title}</h2>
              <span className="text-xs text-slate-500 dark:text-dm-400">{totalAutos} {totalAutos === 1 ? 'resultado' : 'resultados'}</span>
            </div>
          </div>
        </div>
        {showSearch && <div className="admin-inventory-search"><SearchBar id="admin-auto-search" value={searchValue} onSearch={onSearch} label="Buscar autos" placeholderMobile="Buscar autos" placeholder="Buscar por marca, modelo, año..." variant="admin" /></div>}
        {!isSold && <div className="admin-inventory-sort" role="group" aria-label="Ordenar publicados">
          <div className="admin-date-fields" role="group" aria-label="Criterio de ordenamiento">
            {ADMIN_SORT_OPTIONS.map(option => <button key={option.value} type="button" className="touch-manipulation" aria-label={option.accessibleLabel} aria-pressed={sortField === option.value} onClick={() => onSortChange?.(`${option.value}_${ascending ? 'asc' : 'desc'}`)}>{option.label}</button>)}
          </div>
          <button type="button" className="admin-date-direction touch-manipulation" aria-label={ascending ? 'Orden ascendente: más antiguos primero' : 'Orden descendente: más recientes primero'} title={ascending ? 'Cambiar a más recientes primero' : 'Cambiar a más antiguos primero'} onClick={() => onSortChange?.(`${sortField}_${ascending ? 'desc' : 'asc'}`)}>
            <SortDirection aria-hidden="true" />
          </button>
        </div>}
      </div>
      {autos.length === 0 ? (
        <div className="px-6 py-14 text-center">
          <p className="font-semibold text-slate-900 dark:text-white">{emptyTitle}</p>
          <p className="mt-2 mx-auto max-w-md text-sm text-slate-500 dark:text-dm-400">{emptyDescription}</p>
        </div>
      ) : (
        <>
          <div className="admin-table-mobile lg:hidden">
            {autos.map(auto => (
              <article key={auto.id} className="admin-vehicle-mobile">
                <div className="admin-vehicle-summary">
                  {photo(auto)}
                  <div className="min-w-0 flex-1">
                    <p className="admin-vehicle-name text-slate-900 dark:text-white">{auto.marca} {auto.modelo}</p>
                    <div className="mt-1"><PriceDisplay precioUSD={auto.precio} precioARS={auto.precio_ars} primaryClassName="admin-price font-semibold text-accent-600 dark:text-accent-400" secondaryClassName="text-[11px] text-slate-500 dark:text-dm-400" /></div>
                    <div className="admin-mobile-metadata"><span>{auto.anio}</span><span>·</span><MileageDisplay value={auto.kilometros} estado={auto.estado} />{isSold && <SoldDate value={auto.sold_at} />}</div>
                  </div>
                </div>
                {actions(auto)}
              </article>
            ))}
          </div>
          <div className="admin-table-desktop hidden lg:block">
            <table className="w-full table-fixed text-left text-sm">
              <colgroup><col className="w-[32%]" /><col className="w-[7%]" /><col className="w-[11%]" /><col className="w-[18%]" /><col className="w-[32%]" /></colgroup>
              <thead className="border-b border-slate-100 dark:border-dm-800 text-[10px] uppercase tracking-widest text-slate-400 dark:text-dm-500">
                <tr><th scope="col" className="px-5 py-3 font-medium">Vehículo</th><th scope="col" className="px-3 py-3 font-medium">Año</th><th scope="col" className="px-3 py-3 font-medium">Kilómetros</th><th scope="col" className="px-4 py-3 font-medium">Precio</th><th scope="col" className="px-5 py-3 text-right font-medium">Acciones</th></tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-dm-800">
                {autos.map(auto => (
                  <tr key={auto.id} className="hover:bg-slate-50/70 dark:hover:bg-dm-800/25 transition-colors">
                    <td className="px-5 py-4"><div className="flex items-center gap-3">{photo(auto)}<div className="min-w-0"><p className="font-semibold text-slate-900 dark:text-white break-words">{auto.marca} {auto.modelo}</p>{isSold && <div className="mt-1"><SoldDate value={auto.sold_at} /></div>}</div></div></td>
                    <td className="px-3 py-4 text-xs tabular-nums text-slate-500 dark:text-dm-400">{auto.anio || '—'}</td>
                    <td className="px-3 py-4 text-xs tabular-nums text-slate-500 dark:text-dm-400"><MileageDisplay value={auto.kilometros} estado={auto.estado} /></td>
                    <td className="px-4 py-4"><PriceDisplay precioUSD={auto.precio} precioARS={auto.precio_ars} primaryClassName="admin-price font-semibold text-accent-600 dark:text-accent-400" secondaryClassName="text-xs text-slate-500 dark:text-dm-400" /></td>
                    <td className="px-5 py-4">{actions(auto)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
      <Pagination page={pagination?.page ?? 1} totalPages={pagination?.totalPages ?? 1} hasMore={pagination?.hasMore} loading={loading || Boolean(saving)} onPageChange={onPageChange} variant="table" />
    </section>
  );
}
