import { Trash2 } from 'lucide-react';
import MileageDisplay from '../MileageDisplay.jsx';
import Pagination from '../Pagination.jsx';
import PriceDisplay from '../PriceDisplay.jsx';
import SearchBar from '../SearchBar.jsx';
import AdminCarActions from './AdminCarActions.jsx';
import AdminInventoryControls from './AdminInventoryControls.jsx';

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

export const ADMIN_SORT_OPTIONS = [
  { value: 'published_desc', label: 'Recientes' },
  { value: 'published_asc', label: 'Antiguos' },
  { value: 'price_desc', label: 'Mayor precio' },
  { value: 'price_asc', label: 'Menor precio' },
  { value: 'year_desc', label: 'Año: nuevo' },
  { value: 'year_asc', label: 'Año: antiguo' },
];

export const ADMIN_ESTADO_TABS = [
  { value: 'Todos', label: 'Todos' },
  { value: 'Nuevo', label: '0km' },
  { value: 'Usado', label: 'Usados' },
];

function AdminDescription({ description }) {
  const cleanDescription = description?.trim();
  if (!cleanDescription) {
    return <p className="text-xs text-slate-400 dark:text-dm-500 italic">Sin descripción</p>;
  }

  return (
    <p
      title={cleanDescription}
      className="text-xs text-slate-500 dark:text-dm-400 truncate max-w-[200px] lg:max-w-[260px] 2xl:max-w-[440px]"
    >
      {cleanDescription}
    </p>
  );
}

export default function AdminTable({
  autos = [], onEdit, onDelete, saving, loading = false, searchValue = '', onSearch,
  estado = 'Todos', onEstadoChange, sortBy = 'published_desc', onSortChange,
  pagination, onPageChange, onOpenTrash, onMarkSold, onUnmarkSold, isSold = false, showSearch = true,
}) {
  const totalAutos = pagination?.total ?? autos.length;
  const hasFilters = searchValue.trim() || estado !== 'Todos';
  const title = isSold ? 'Autos vendidos' : 'Autos publicados';
  const emptyTitle = hasFilters ? 'No encontramos autos' : isSold ? 'Aún no hay autos vendidos' : 'Aún no hay autos publicados';
  const emptyDescription = hasFilters ? 'Probá con otra marca, modelo, año o estado.' : isSold
    ? 'Los vehículos que marques como vendidos se conservarán acá con su ficha y sus fotos.'
    : 'Publicá el primer vehículo desde Nuevo vehículo para que aparezca en el catálogo público.';
  const actions = auto => <AdminCarActions auto={auto} onEdit={onEdit} onDelete={onDelete} onMarkSold={onMarkSold} onUnmarkSold={onUnmarkSold} isSold={isSold} disabled={loading || Boolean(saving)} />;
  const photo = (auto, mobile) => (
    <div className={mobile ? 'h-16 w-20 shrink-0 rounded-xl bg-slate-100 dark:bg-dm-800 overflow-hidden' : 'h-12 w-16 shrink-0 rounded-xl bg-slate-100 dark:bg-dm-800 overflow-hidden'}>
      {auto.fotos?.[0] ? <img src={auto.fotos[0]} alt={auto.marca + ' ' + auto.modelo} className="h-full w-full object-cover" loading="lazy" /> : <div className="flex h-full items-center justify-center text-[10px] text-slate-400">Sin foto</div>}
    </div>
  );
  return (
    <section className="glass-panel">
      <div className="admin-list-toolbar admin-inventory-toolbar">
        <div className="admin-list-title">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-slate-900 dark:text-white">{title}</h2>
              <span className="text-xs text-slate-500 dark:text-dm-400">{totalAutos} {totalAutos === 1 ? 'resultado' : 'resultados'}</span>
              {onOpenTrash && <button type="button" onClick={onOpenTrash} className="btn-secondary gap-1.5" aria-label="Papelera"><Trash2 className="h-3.5 w-3.5" />Papelera</button>}
            </div>
            {isSold && <p className="mt-1 text-[11px] text-slate-400 dark:text-dm-500">Ficha y fotos conservadas, sin vencimiento.</p>}
          </div>
        </div>
        {showSearch && <div className="admin-inventory-search"><SearchBar id="admin-auto-search" value={searchValue} onSearch={onSearch} label="Buscar autos" placeholderMobile="Buscar autos" placeholder="Buscar por marca, modelo, año..." variant="admin" /></div>}
        <AdminInventoryControls estado={estado} onEstadoChange={onEstadoChange} estadoOptions={ADMIN_ESTADO_TABS} sortBy={sortBy} onSortChange={onSortChange} sortOptions={ADMIN_SORT_OPTIONS} />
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
                  {photo(auto, true)}
                  <div className="min-w-0 flex-1">
                    <p className="admin-vehicle-name text-slate-900 dark:text-white">{auto.marca} {auto.modelo}</p>
                    <div className="mt-1"><PriceDisplay precioUSD={auto.precio} precioARS={auto.precio_ars} primaryClassName="admin-price font-semibold text-accent-600 dark:text-accent-400" secondaryClassName="text-[11px] text-slate-500 dark:text-dm-400" /></div>
                    <div className="admin-mobile-metadata"><span>{auto.anio}</span><span>·</span><MileageDisplay value={auto.kilometros} estado={auto.estado} /><span className="rounded-md bg-slate-100 dark:bg-dm-800 px-1.5 py-0.5">{auto.estado}</span>{isSold && <SoldDate value={auto.sold_at} />}</div>
                  </div>
                </div>
                <p className="mt-2 text-[11px] text-slate-500 dark:text-dm-400">{auto.fotos?.length ?? 0} foto{auto.fotos?.length === 1 ? '' : 's'}</p>
                {actions(auto)}
              </article>
            ))}
          </div>
          <div className="admin-table-desktop hidden lg:block">
            <table className="w-full table-fixed text-left text-sm">
              <colgroup><col className="w-[36%]" /><col className="w-[18%]" /><col className="w-[12%]" /><col className="w-[34%]" /></colgroup>
              <thead className="border-b border-slate-100 dark:border-dm-800 text-[10px] uppercase tracking-widest text-slate-400 dark:text-dm-500">
                <tr><th scope="col" className="px-5 py-3 font-medium">Vehículo</th><th scope="col" className="px-4 py-3 font-medium">Precio</th><th scope="col" className="px-4 py-3 font-medium">Estado</th><th scope="col" className="px-5 py-3 text-right font-medium">Acciones</th></tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-dm-800">
                {autos.map(auto => (
                  <tr key={auto.id} className="hover:bg-slate-50/70 dark:hover:bg-dm-800/25 transition-colors">
                    <td className="px-5 py-4"><div className="flex items-center gap-3">{photo(auto, false)}<div className="min-w-0"><p className="font-semibold text-slate-900 dark:text-white break-words">{auto.marca} {auto.modelo}</p><p className="mt-1 text-xs text-slate-500 dark:text-dm-400">{auto.anio} · <MileageDisplay value={auto.kilometros} estado={auto.estado} /> · {auto.fotos?.length ?? 0} foto{auto.fotos?.length === 1 ? '' : 's'}</p>{isSold && <div className="mt-1"><SoldDate value={auto.sold_at} /></div>}<AdminDescription description={auto.descripcion} /></div></div></td>
                    <td className="px-4 py-4"><PriceDisplay precioUSD={auto.precio} precioARS={auto.precio_ars} primaryClassName="admin-price font-semibold text-accent-600 dark:text-accent-400" secondaryClassName="text-xs text-slate-500 dark:text-dm-400" /></td>
                    <td className="px-4 py-4"><span className="rounded-lg bg-slate-100 dark:bg-dm-800 px-2 py-1 text-xs text-slate-600 dark:text-dm-300">{auto.estado}</span></td>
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
