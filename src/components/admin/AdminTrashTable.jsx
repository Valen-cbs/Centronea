import { RotateCcw, Trash2, Clock, AlertTriangle, ArrowLeft } from 'lucide-react';
import PriceDisplay from '../PriceDisplay.jsx';
import Pagination from '../Pagination.jsx';
import SearchBar from '../SearchBar.jsx';
import SegmentedTabs from '../SegmentedTabs.jsx';
import SortSelect from '../SortSelect.jsx';
import { ADMIN_SORT_OPTIONS, ADMIN_ESTADO_TABS } from './AdminTable.jsx';

function getDaysRemaining(deletedAt, retentionDays = 30) {
  if (!deletedAt) return retentionDays;
  const deletedTime = new Date(deletedAt).getTime();
  if (Number.isNaN(deletedTime)) return retentionDays;
  const expireTime = deletedTime + retentionDays * 24 * 60 * 60 * 1000;
  const diffMs = expireTime - Date.now();
  const diffDays = Math.ceil(diffMs / (24 * 60 * 60 * 1000));
  return Math.max(0, diffDays);
}

function formatDeletedDate(deletedAt, compact = false) {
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
  autos = [],
  onRestore,
  onPermanentDelete,
  onEmptyTrash,
  onBack,
  saving = false,
  loading = false,
  searchValue = '',
  onSearch,
  estado = 'Todos',
  onEstadoChange,
  sortBy = 'published_desc',
  onSortChange,
  pagination,
  onPageChange,
  showSearch = false,
}) {
  const totalAutos = pagination?.total ?? autos.length;
  const hasFilters = searchValue.trim() || estado !== 'Todos';
  const emptyTitle = hasFilters ? 'No encontramos autos en la papelera' : 'La papelera está vacía';
  const emptyDescription = hasFilters ? 'Probá con otra marca, modelo, año o estado.' : 'No hay vehículos eliminados en este momento.';

  const retention = (auto, compact = false) => {
    const days = getDaysRemaining(auto.deleted_at);
    const soon = days <= 5;
    const Icon = soon ? AlertTriangle : Clock;
    return <span className={soon ? 'admin-retention-badge border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-500/20 dark:bg-amber-500/10 dark:text-amber-400' : 'admin-retention-badge border-slate-200 bg-slate-50 text-slate-500 dark:border-dm-700 dark:bg-dm-800 dark:text-dm-400'}><Icon className="h-3 w-3 shrink-0" />{days === 0 ? 'Purga inminente' : compact ? days + 'd restantes' : days + ' día' + (days === 1 ? '' : 's') + ' restante' + (days === 1 ? '' : 's')}</span>;
  };
  const actions = (auto, mobile = false) => (
    <div className={mobile ? 'admin-trash-actions' : 'flex items-center justify-end gap-2'}>
      <button type="button" onClick={() => onRestore?.(auto)} disabled={saving || loading} className="admin-trash-restore min-h-10 inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 dark:border-dm-700 bg-white dark:bg-dm-900 px-3 text-xs font-semibold text-slate-700 dark:text-dm-200 hover:bg-slate-50 dark:hover:bg-dm-800 disabled:opacity-50" title={auto.sold_at ? 'Restaurar a Autos vendidos' : 'Restaurar al catálogo activo'}><RotateCcw className="h-3.5 w-3.5 shrink-0" />Restaurar</button>
      <button type="button" onClick={() => onPermanentDelete?.(auto)} disabled={saving || loading} className="min-h-10 inline-flex items-center justify-center gap-1.5 rounded-xl border border-rose-200 dark:border-rose-500/25 bg-rose-50/50 dark:bg-rose-500/5 px-3 text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-100 dark:hover:bg-rose-500/10 disabled:opacity-50" title="Eliminar permanentemente de la base de datos"><Trash2 className="h-3.5 w-3.5 shrink-0" />Eliminar</button>
    </div>
  );
  const photo = (auto, mobile) => (
    <div className={mobile ? 'h-16 w-20 shrink-0 overflow-hidden rounded-xl bg-slate-100 dark:bg-dm-800' : 'h-12 w-16 shrink-0 overflow-hidden rounded-xl bg-slate-100 dark:bg-dm-800'}>
      {auto.fotos?.[0] ? <img src={auto.fotos[0]} alt={auto.marca + ' ' + auto.modelo} className="h-full w-full object-cover" loading="lazy" /> : <div className="flex h-full items-center justify-center text-[10px] text-slate-400">Sin foto</div>}
    </div>
  );
  return (
    <section className="glass-panel">
      <div className="admin-list-toolbar">
        <div className="admin-list-title">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-slate-900 dark:text-white">Papelera</h2>
              {autos.length > 0 && onEmptyTrash && (
                <button
                  type="button"
                  onClick={onEmptyTrash}
                  disabled={saving || loading}
                  className="min-h-10 inline-flex items-center justify-center gap-1.5 rounded-xl border border-rose-200 dark:border-rose-500/25 px-3 text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10 disabled:opacity-50"
                  aria-label="Vaciar papelera"
                  title="Vaciar papelera"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span className="sm:hidden">Vaciar</span>
                  <span className="hidden sm:inline">Vaciar papelera</span>
                </button>
              )}
            </div>
            <p className="mt-1 text-xs text-slate-500 dark:text-dm-400">
              {totalAutos} {totalAutos === 1 ? 'resultado' : 'resultados'}
            </p>
            <p className="admin-trash-hint mt-1 text-[11px] text-slate-400 dark:text-dm-500 flex items-center gap-1">
              <Clock className="h-3 w-3 shrink-0" />
              Se eliminan a los 30 días.
            </p>
          </div>
          {onEstadoChange && (
            <SegmentedTabs tabs={ADMIN_ESTADO_TABS} activeTab={estado} onChange={onEstadoChange} />
          )}
        </div>
        <div className="admin-list-filters">
          {showSearch && onSearch && (
            <SearchBar
              id="admin-trash-search"
              value={searchValue}
              onSearch={onSearch}
              label="Buscar autos"
              placeholder="Buscar por marca, modelo, año..."
              variant="admin"
            />
          )}
          <SortSelect
            value={sortBy}
            onChange={onSortChange}
            options={ADMIN_SORT_OPTIONS}
            ariaLabel="Criterio de ordenamiento"
            size="admin"
          />
        </div>
      </div>
      {autos.length === 0 ? (
        <div className="px-5 py-14 text-center">
          <div className="mx-auto mb-4 flex h-11 w-11 items-center justify-center rounded-xl bg-slate-100 dark:bg-dm-800 text-slate-400"><Trash2 className="h-5 w-5" /></div>
          <h3 className="text-base font-semibold text-slate-900 dark:text-white">{emptyTitle}</h3>
          <p className="mt-2 text-sm text-slate-500 dark:text-dm-400">{emptyDescription}</p>
          {onBack && !hasFilters && <button type="button" onClick={onBack} className="btn-secondary mt-5 gap-2" aria-label="Volver a autos publicados"><ArrowLeft className="h-4 w-4" />Volver a autos publicados</button>}
        </div>
      ) : (
        <>
          <div className="admin-trash-mobile lg:hidden">
            {autos.map(auto => (
              <article key={auto.id} className="admin-vehicle-mobile">
                <div className="admin-vehicle-summary">
                  {photo(auto, true)}
                  <div className="min-w-0 flex-1">
                    <p className="admin-vehicle-name text-slate-900 dark:text-white">{auto.marca} {auto.modelo}</p>
                    <p className="mt-1 text-[11px] text-slate-500 dark:text-dm-400">Año {auto.anio}</p>
                    <div className="mt-1"><PriceDisplay precioUSD={auto.precio} precioARS={auto.precio_ars} primaryClassName="text-sm font-semibold text-accent-600 dark:text-accent-400" secondaryClassName="text-[11px] text-slate-500 dark:text-dm-400" /></div>
                  </div>
                </div>
                <div className="admin-trash-date-row">
                  <span className="text-slate-400 dark:text-dm-500" title={'Eliminado el ' + formatDeletedDate(auto.deleted_at)}>Eliminado: {formatDeletedDate(auto.deleted_at, true)}</span>
                  {retention(auto, true)}
                </div>
                {actions(auto, true)}
              </article>
            ))}
          </div>
          <div className="admin-trash-desktop hidden lg:block">
            <table className="w-full table-fixed text-left text-sm">
              <colgroup><col className="w-[28%]" /><col className="w-[17%]" /><col className="w-[13%]" /><col className="w-[16%]" /><col className="w-[26%]" /></colgroup>
              <thead className="border-b border-slate-100 dark:border-dm-800 text-[10px] uppercase tracking-widest text-slate-400 dark:text-dm-500"><tr><th className="px-5 py-3 font-medium">Vehículo</th><th className="px-4 py-3 font-medium">Precio</th><th className="px-4 py-3 font-medium">Eliminado el</th><th className="px-4 py-3 font-medium">Retención</th><th className="px-5 py-3 font-medium text-right">Acciones</th></tr></thead>
              <tbody className="divide-y divide-slate-100 dark:divide-dm-800">
                {autos.map(auto => <tr key={auto.id} className="hover:bg-slate-50/70 dark:hover:bg-dm-800/25 transition-colors">
                  <td className="px-5 py-4"><div className="flex items-center gap-3">{photo(auto,false)}<div className="min-w-0"><p className="font-semibold text-slate-900 dark:text-white break-words">{auto.marca} {auto.modelo}</p><p className="mt-1 text-xs text-slate-500 dark:text-dm-400">Año {auto.anio}</p></div></div></td>
                  <td className="px-4 py-4"><PriceDisplay precioUSD={auto.precio} precioARS={auto.precio_ars} primaryClassName="text-sm font-semibold text-accent-600 dark:text-accent-400" secondaryClassName="text-xs text-slate-500 dark:text-dm-400" /></td>
                  <td className="px-4 py-4 text-xs text-slate-500 dark:text-dm-400">{formatDeletedDate(auto.deleted_at)}</td>
                  <td className="px-4 py-4">{retention(auto)}</td>
                  <td className="px-5 py-4">{actions(auto)}</td>
                </tr>)}
              </tbody>
            </table>
          </div>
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
      {autos.length > 0 && onBack && <div className="border-t border-slate-100 dark:border-dm-800 px-4 py-3"><button type="button" onClick={onBack} className="inline-flex min-h-10 items-center gap-2 text-xs font-medium text-slate-500 dark:text-dm-400" aria-label="Volver a autos publicados"><ArrowLeft className="h-3.5 w-3.5" />Volver a autos publicados</button></div>}
    </section>
  );
}
