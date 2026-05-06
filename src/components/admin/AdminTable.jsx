import { useMemo, useState } from 'react';
import MileageDisplay from '../MileageDisplay.jsx';
import PriceDisplay from '../PriceDisplay.jsx';
import SearchBar from '../SearchBar.jsx';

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
  const cleanDescription = description?.trim() || 'Sin descripcion cargada.';
  const canExpand = cleanDescription.length > DESCRIPTION_PREVIEW_LIMIT;

  return (
    <div className="mt-1 max-w-sm">
      <p
        className={`text-xs leading-5 text-slate-500 transition-all ${
          canExpand && !isExpanded ? 'line-clamp-2' : ''
        }`}
      >
        {cleanDescription}
      </p>
      {canExpand && (
        <button
          type="button"
          onClick={() => setIsExpanded((current) => !current)}
          className="mt-1 text-xs font-semibold text-brand-600 hover:text-brand-800 focus:outline-none focus:underline"
        >
          {isExpanded ? 'Ver menos' : 'Ver mas'}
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
      <div className="flex flex-col gap-4 border-b border-slate-100 px-6 py-5 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h2 className="text-xl font-semibold text-slate-900">Autos publicados</h2>
          <p className="mt-1 text-sm text-slate-500">
            {hasSearch
              ? `${totalAutos} resultado${totalAutos === 1 ? '' : 's'} encontrado${
                  totalAutos === 1 ? '' : 's'
                }.`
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
            placeholder="Buscar por marca, modelo, año, estado..."
            variant="admin"
          />
          <label className="sr-only" htmlFor="admin-sort-by">
            Ordenar publicaciones
          </label>
          <select
            id="admin-sort-by"
            value={sortBy}
            onChange={(event) => onSortChange?.(event.target.value)}
            className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-700 outline-none transition focus:border-accent-400 focus:ring-4 focus:ring-accent-100 sm:h-12 sm:rounded-2xl"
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
        <table className="min-w-full divide-y divide-slate-100 text-left text-sm">
          <thead className="bg-slate-50 text-slate-500">
            <tr>
              <th className="px-6 py-4 font-medium">Vehículo</th>
              <th className="px-6 py-4 font-medium">Año</th>
              <th className="px-6 py-4 font-medium">Kilometros</th>
              <th className="px-6 py-4 font-medium">Estado</th>
              <th className="px-6 py-4 font-medium">Precio</th>
              <th className="px-6 py-4 font-medium">Fotos</th>
              <th className="px-6 py-4 font-medium text-right">Acciones</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 bg-white">
            {autos.length ? (
              autos.map((auto) => (
                <tr key={auto.id} className="align-top">
                  <td className="px-6 py-5">
                    <div className="flex items-center gap-4">
                      <img
                        src={
                          auto.fotos?.[0] ||
                          'https://images.unsplash.com/photo-1503376780353-7e6692767b70?auto=format&fit=crop&w=300&q=80'
                        }
                        alt={`${auto.marca} ${auto.modelo}`}
                        className="h-14 w-20 rounded-2xl object-cover"
                      />
                      <div>
                        <p className="font-semibold text-slate-900">
                          {auto.marca} {auto.modelo}
                        </p>
                        <AdminDescription description={auto.descripcion} />
                      </div>
                    </div>
                  </td>
                  <td className="px-6 py-5 font-medium text-slate-700">{auto.anio}</td>
                  <td className="px-6 py-5">
                    <span className="inline-flex rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600">
                      <MileageDisplay value={auto.kilometros} />
                    </span>
                  </td>
                  <td className="px-6 py-5">
                    <span className="rounded-full bg-brand-50 px-3 py-1 text-xs font-semibold text-brand-800">
                      {auto.estado}
                    </span>
                  </td>

                  <td className="px-6 py-5">
                    <PriceDisplay
                      precioUSD={auto.precio}
                      precioARS={auto.precio_ars}
                      primaryClassName="text-base font-bold text-accent-600"
                      secondaryClassName="mt-1 text-xs font-medium text-slate-500"
                    />
                  </td>

                  <td className="px-6 py-5 text-slate-600">{auto.fotos?.length ?? 0}</td>
                  <td className="px-6 py-5">
                    <div className="flex justify-end gap-3">
                      <button
                        type="button"
                        onClick={() => {
                          onEdit(auto);
                          window.scrollTo({ top: 0, behavior: 'smooth' });
                        }}
                        className="rounded-2xl border border-slate-200 px-4 py-2 font-semibold text-slate-700 transition hover:border-brand-300 hover:text-brand-700"
                      >
                        Editar
                      </button>
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => onDelete(auto)}
                        className="rounded-2xl border border-rose-200 px-4 py-2 font-semibold text-rose-600 transition hover:bg-rose-50 disabled:opacity-50"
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
                  <p className="font-semibold text-slate-900">No encontramos autos</p>
                  <p className="mt-2 text-sm text-slate-500">
                    Proba con otra marca, modelo, año o estado.
                  </p>
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {totalPages > 1 && (
        <div className="flex flex-col gap-3 border-t border-slate-100 bg-white/80 px-4 py-4 sm:px-6 lg:flex-row lg:items-center lg:justify-between">
          <p className="text-sm font-semibold text-slate-600">
            Página {currentPage} de {totalPages}
          </p>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={currentPage <= 1}
              onClick={() => onPageChange?.(currentPage - 1)}
              className="inline-flex h-10 items-center justify-center rounded-2xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 shadow-sm transition hover:border-brand-300 hover:text-brand-700 focus:outline-none focus:ring-4 focus:ring-brand-100 disabled:cursor-not-allowed disabled:opacity-50"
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
                  className={`inline-flex h-10 min-w-10 items-center justify-center rounded-2xl px-3 text-sm font-semibold transition focus:outline-none focus:ring-4 ${
                    isActive
                      ? 'bg-slate-950 text-white shadow-md shadow-slate-950/20 focus:ring-slate-200'
                      : 'border border-slate-200 bg-white text-slate-700 shadow-sm hover:border-brand-300 hover:text-brand-700 focus:ring-brand-100'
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
              className="inline-flex h-10 items-center justify-center rounded-2xl bg-accent-500 px-4 text-sm font-semibold text-white shadow-md shadow-accent-500/20 transition hover:bg-accent-600 focus:outline-none focus:ring-4 focus:ring-accent-200 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Siguiente
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
