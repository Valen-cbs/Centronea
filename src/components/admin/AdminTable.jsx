import { useMemo, useState } from 'react';
import MileageDisplay from '../MileageDisplay.jsx';
import PriceDisplay from '../PriceDisplay.jsx';
import SearchBar from '../SearchBar.jsx';
import { DEFAULT_CAR_IMAGE_URL } from '../../lib/storage.js';

const DESCRIPTION_PREVIEW_LIMIT = 150;
const ADMIN_SORT_OPTIONS = [
  { value: 'published_desc', label: 'Más nuevo primero' },
  { value: 'published_asc', label: 'Más viejo primero' },
];

function getVisiblePageNumbers(currentPage, totalPages) {
  const visiblePages = 5;
  const halfWindow = Math.floor(visiblePages / 2);
  const startPage = Math.max(1, Math.min(currentPage - halfWindow, totalPages - visiblePages + 1));
  const endPage = Math.min(totalPages, startPage + visiblePages - 1);

  return Array.from({ length: endPage - startPage + 1 }, (_, index) => startPage + index);
}

function AdminDescription({ description }) {
  const [isExpanded, setIsExpanded] = useState(false);
  const cleanDescription = description?.trim() || 'Sin descripción cargada.';
  const canExpand = cleanDescription.length > DESCRIPTION_PREVIEW_LIMIT;

  return (
    <div className="mt-1 max-w-sm">
      <p
        className={`text-xs leading-5 text-slate-500 dark:text-dm-400 transition-all ${
          canExpand && !isExpanded ? 'line-clamp-2' : ''
        }`}
      >
        {cleanDescription}
      </p>
      {canExpand && (
        <button
          type="button"
          onClick={() => setIsExpanded((current) => !current)}
          className="mt-1 text-xs font-semibold text-accent-600 dark:text-accent-400 hover:underline focus:outline-none"
        >
          {isExpanded ? 'Ver menos' : 'Ver más'}
        </button>
      )}
    </div>
  );
}

export default function AdminTable({
  autos,
  onEdit,
  onDelete,
  saving,
  searchValue = '',
  onSearch,
  sortBy = 'published_desc',
  onSortChange,
  pagination,
  onPageChange,
}) {
  const hasSearch = searchValue.trim().length > 0;
  const currentPage = pagination?.page ?? 1;
  const totalPages = pagination?.totalPages ?? 1;
  const pageSize = pagination?.pageSize ?? autos.length;
  const totalAutos = pagination?.total ?? autos.length;
  const hasPageItems = autos.length > 0;
  const firstItem = hasPageItems ? (currentPage - 1) * pageSize + 1 : 0;
  const lastItem = hasPageItems ? Math.min(totalAutos, firstItem + autos.length - 1) : 0;
  const pageNumbers = useMemo(
    () => getVisiblePageNumbers(currentPage, totalPages),
    [currentPage, totalPages],
  );

  return (
    <div className="glass-panel overflow-hidden">
      <div className="flex flex-col gap-4 border-b border-slate-100 dark:border-dm-800 px-6 py-5 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">Autos publicados</h2>
          <p className="mt-1 text-sm text-slate-500 dark:text-dm-400">
            {hasSearch
              ? `${totalAutos} resultado${totalAutos === 1 ? '' : 's'} encontrado${totalAutos === 1 ? '' : 's'}.`
              : totalAutos && hasPageItems
                ? `Mostrando ${firstItem}-${lastItem} de ${totalAutos} autos.`
                : totalAutos
                  ? `${totalAutos} autos publicados.`
                  : 'Gestiona el inventario visible en el catálogo principal.'}
          </p>
        </div>

        <div className="grid w-full gap-2 sm:grid-cols-[minmax(0,1fr)_13rem] lg:max-w-2xl">
          <SearchBar
            id="admin-auto-search"
            value={searchValue}
            onSearch={onSearch}
            label="Buscar autos"
            placeholder="Buscar por marca, modelo, año..."
            variant="admin"
          />

          <select
            value={sortBy}
            onChange={(event) => onSortChange(event.target.value)}
            className="field-base h-10 py-2 sm:h-12"
          >
            {ADMIN_SORT_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full min-w-[760px] text-left text-sm">
          <thead className="border-b border-slate-100 dark:border-dm-800 bg-slate-50/80 dark:bg-dm-900/80 text-xs font-semibold uppercase tracking-[0.16em] text-slate-500 dark:text-dm-400">
            <tr>
              <th className="px-6 py-4">Vehículo</th>
              <th className="px-6 py-4">Año</th>
              <th className="px-6 py-4">Kilómetros</th>
              <th className="px-6 py-4">Estado</th>
              <th className="px-6 py-4">Precio</th>
              <th className="px-6 py-4">Fotos</th>
              <th className="px-6 py-4 text-right">Acciones</th>
            </tr>
          </thead>

          <tbody className="divide-y divide-slate-100 dark:divide-dm-800">
            {autos.length > 0 ? (
              autos.map((auto) => (
                <tr
                  key={auto.id}
                  className="transition hover:bg-slate-50/60 dark:hover:bg-dm-800/30"
                >
                  <td className="px-6 py-4">
                    <div className="flex items-center gap-3">
                      <img
                        src={auto.fotos?.[0] || DEFAULT_CAR_IMAGE_URL}
                        alt={`${auto.marca} ${auto.modelo}`}
                        className="h-14 w-20 rounded-2xl object-cover border border-slate-200/60 dark:border-dm-700 bg-slate-100 dark:bg-dm-800"
                      />
                      <div>
                        <p className="font-bold text-slate-900 dark:text-white">
                          {auto.marca} {auto.modelo}
                        </p>
                        <AdminDescription description={auto.descripcion} />
                      </div>
                    </div>
                  </td>
                  <td className="px-6 py-4 font-semibold text-slate-700 dark:text-dm-200">{auto.anio}</td>
                  <td className="px-6 py-4">
                    <span className="inline-flex rounded-full bg-slate-100 dark:bg-dm-800 px-3 py-1 text-xs font-semibold text-slate-600 dark:text-dm-300">
                      <MileageDisplay value={auto.kilometros} />
                    </span>
                  </td>
                  <td className="px-6 py-4">
                    <span className="rounded-full bg-slate-100 dark:bg-dm-800 px-3 py-1 text-xs font-semibold text-slate-800 dark:text-white">
                      {auto.estado}
                    </span>
                  </td>

                  <td className="px-6 py-4">
                    <PriceDisplay
                      precioUSD={auto.precio}
                      precioARS={auto.precio_ars}
                      primaryClassName="text-sm font-bold text-accent-600 dark:text-accent-400"
                      secondaryClassName="mt-0.5 text-xs font-medium text-slate-500 dark:text-dm-400"
                    />
                  </td>

                  <td className="px-6 py-4 text-slate-500 dark:text-dm-400">{auto.fotos?.length ?? 0}</td>
                  <td className="px-6 py-4 text-right">
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          onEdit(auto);
                          window.scrollTo({ top: 0, behavior: 'smooth' });
                        }}
                        className="rounded-xl border border-slate-200 dark:border-dm-700 bg-white dark:bg-dm-900 px-3.5 py-1.5 text-xs font-semibold text-slate-700 dark:text-dm-200 transition hover:border-slate-300 dark:hover:border-dm-500 hover:text-slate-900 dark:hover:text-white"
                      >
                        Editar
                      </button>
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => onDelete(auto)}
                        className="rounded-xl border border-rose-200 dark:border-rose-500/30 bg-rose-50/50 dark:bg-rose-500/10 px-3.5 py-1.5 text-xs font-semibold text-rose-600 dark:text-rose-400 transition hover:bg-rose-100 dark:hover:bg-rose-500/20 disabled:opacity-50"
                      >
                        Eliminar
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan={7} className="px-6 py-12 text-center">
                  <p className="font-semibold text-slate-900 dark:text-white">No encontramos autos</p>
                  <p className="mt-2 text-sm text-slate-500 dark:text-dm-400">
                    Probá con otra marca, modelo, año o estado.
                  </p>
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {totalPages > 1 && (
        <div className="flex flex-col gap-3 border-t border-slate-100 dark:border-dm-800 bg-white/80 dark:bg-dm-900/60 px-4 py-4 sm:px-6 lg:flex-row lg:items-center lg:justify-between">
          <p className="text-sm font-medium text-slate-600 dark:text-dm-300">
            Página <span className="font-semibold text-slate-900 dark:text-white">{currentPage}</span> de{' '}
            <span className="font-semibold text-slate-900 dark:text-white">{totalPages}</span>
          </p>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={currentPage <= 1}
              onClick={() => onPageChange?.(currentPage - 1)}
              className="btn-secondary h-9 px-3 text-xs"
            >
              Anterior
            </button>

            {pageNumbers.map((pageNumber) => {
              const isActive = pageNumber === currentPage;
              return (
                <button
                  key={pageNumber}
                  type="button"
                  disabled={isActive}
                  onClick={() => onPageChange?.(pageNumber)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`inline-flex h-9 min-w-9 items-center justify-center rounded-xl px-2.5 text-xs font-semibold transition focus:outline-none focus:ring-4 ${
                    isActive
                      ? 'bg-slate-950 text-white shadow-md shadow-slate-950/20 dark:bg-accent-500 dark:text-dm-950'
                      : 'border border-slate-200 bg-white text-slate-700 shadow-sm hover:border-slate-300 dark:border-dm-700 dark:bg-dm-800 dark:text-dm-200 dark:hover:border-dm-600'
                  }`}
                >
                  {pageNumber}
                </button>
              );
            })}

            <button
              type="button"
              disabled={currentPage >= totalPages}
              onClick={() => onPageChange?.(currentPage + 1)}
              className="btn-secondary h-9 px-3 text-xs"
            >
              Siguiente
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
