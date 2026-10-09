import { Trash2 } from 'lucide-react';
import MileageDisplay from '../MileageDisplay.jsx';
import Pagination from '../Pagination.jsx';
import PriceDisplay from '../PriceDisplay.jsx';
import SearchBar from '../SearchBar.jsx';
import SegmentedTabs from '../SegmentedTabs.jsx';
import SortSelect from '../SortSelect.jsx';

const ADMIN_SORT_OPTIONS = [
  { value: 'published_desc', label: 'Más recientes' },
  { value: 'published_asc', label: 'Más antiguos' },
  { value: 'price_desc', label: 'Más caro a más barato' },
  { value: 'price_asc', label: 'Más barato a más caro' },
  { value: 'year_desc', label: 'Año más nuevo' },
  { value: 'year_asc', label: 'Año más antiguo' },
];

const ADMIN_ESTADO_TABS = [
  { value: 'Todos', label: 'Todos' },
  { value: 'Nuevo', label: '0km' },
  { value: 'Usado', label: 'Usados' },
  { value: 'Reservado', label: 'Reservados' },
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
  autos = [],
  onEdit,
  onDelete,
  saving,
  loading = false,
  searchValue = '',
  onSearch,
  estado = 'Todos',
  onEstadoChange,
  sortBy = 'published_desc',
  onSortChange,
  pagination,
  onPageChange,
  onOpenTrash,
}) {
  const currentPage = pagination?.page ?? 1;
  const totalPages = pagination?.totalPages ?? 1;
  const totalAutos = pagination?.total ?? autos.length;

  return (
    <div className="glass-panel overflow-hidden">
      {/* Top Header / Search & Sort */}
      <div className="flex flex-col gap-3 sm:gap-5 xl:grid xl:grid-cols-[minmax(28rem,auto)_minmax(0,1fr)] xl:items-end xl:gap-6 border-b border-slate-100 dark:border-dm-800 p-3.5 sm:p-6">
        {/* Fila Superior: Título + Segmented Tabs de Estado */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2 sm:gap-2.5">
              <h2 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white">Autos publicados</h2>
              {onOpenTrash && (
                <button
                  type="button"
                  onClick={onOpenTrash}
                  className="inline-flex items-center gap-1.5 h-8 sm:h-8.5 px-2.5 sm:px-3 rounded-xl text-xs sm:text-sm font-semibold text-slate-600 hover:text-rose-600 dark:text-dm-300 dark:hover:text-rose-400 bg-slate-100/80 hover:bg-rose-50 dark:bg-dm-800/80 dark:hover:bg-rose-500/10 border border-slate-200/80 dark:border-dm-700/80 hover:border-rose-200 dark:hover:border-rose-500/30 transition-all cursor-pointer touch-manipulation shrink-0 active:scale-95"
                  title="Papelera"
                  aria-label="Papelera"
                >
                  <Trash2 className="h-3.5 w-3.5 sm:h-4 sm:w-4 stroke-[1.8] shrink-0" />
                  <span>Papelera</span>
                </button>
              )}
            </div>
            <p className="mt-0.5 sm:mt-1 text-xs sm:text-sm text-slate-500 dark:text-dm-400">
              {`${totalAutos} ${totalAutos === 1 ? 'resultado' : 'resultados'}`}
            </p>
          </div>

          {/* Segmented Control iOS consistente con Home */}
          {onEstadoChange && (
            <SegmentedTabs
              tabs={ADMIN_ESTADO_TABS}
              activeTab={estado}
              onChange={onEstadoChange}
              layoutId="adminEstadoFilter"
            />
          )}
        </div>

        {/* Fila Inferior: Búsqueda y Ordenamiento */}
        <div className="flex flex-col gap-1.5 w-full">
          <div className="grid w-full gap-2 sm:gap-2.5 sm:grid-cols-[minmax(0,1fr)_18.5rem]">
            <SearchBar
              id="admin-auto-search"
              value={searchValue}
              onSearch={onSearch}
              label="Buscar autos"
              placeholder="Buscar por marca, modelo, año..."
              variant="admin"
            />

            <SortSelect
              value={sortBy}
              onChange={onSortChange}
              options={ADMIN_SORT_OPTIONS}
              ariaLabel="Criterio de ordenamiento"
              size="admin"
            />
          </div>

        </div>
      </div>

      {/* MOBILE CARD LIST (< md) */}
      <div className="divide-y divide-slate-100 dark:divide-dm-800 md:hidden">
        {autos.length > 0 ? (
          autos.map((auto) => (
            <div key={auto.id} className="p-3 sm:p-4">
              <div className="flex gap-3 items-center">
                <div className="h-16 w-20 shrink-0 overflow-hidden rounded-xl border border-slate-200/60 dark:border-dm-700 bg-slate-100 dark:bg-dm-800">
                  {auto.fotos?.[0] ? (
                    <img
                      src={auto.fotos[0]}
                      alt={`${auto.marca} ${auto.modelo}`}
                      className="h-full w-full object-cover"
                      loading="lazy"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center text-xs text-slate-400 dark:text-dm-500">
                      Sin foto
                    </div>
                  )}
                </div>

                <div className="min-w-0 flex-1 space-y-0.5">
                  <p className="font-bold text-slate-900 dark:text-white truncate text-[15px] sm:text-base leading-tight">
                    {auto.marca} {auto.modelo}
                  </p>

                  <PriceDisplay
                    precioUSD={auto.precio}
                    precioARS={auto.precio_ars}
                    primaryClassName="text-sm font-bold text-accent-600 dark:text-accent-400"
                    secondaryClassName="text-xs font-medium text-slate-500 dark:text-dm-400"
                  />

                  <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                    <span className="rounded-md bg-slate-100 dark:bg-dm-800 px-2 py-0.5 text-[11px] font-semibold text-slate-700 dark:text-dm-200">
                      {auto.anio}
                    </span>
                    <span className="rounded-md bg-slate-100 dark:bg-dm-800 px-2 py-0.5 text-[11px] font-semibold text-slate-600 dark:text-dm-300">
                      <MileageDisplay value={auto.kilometros} estado={auto.estado} />
                    </span>
                    <span className="rounded-md bg-slate-100 dark:bg-dm-800 px-2 py-0.5 text-[11px] font-semibold text-slate-800 dark:text-white">
                      {auto.estado}
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between mt-2.5">
                <span className="text-xs text-slate-400 dark:text-dm-500 font-medium">
                  {auto.fotos?.length ?? 0} foto{auto.fotos?.length === 1 ? '' : 's'}
                </span>

                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => onEdit(auto)}
                    className="rounded-lg border border-slate-200 dark:border-dm-700 bg-white dark:bg-dm-900 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-dm-200 transition hover:border-slate-300 dark:hover:border-dm-500 hover:text-slate-900 dark:hover:text-white"
                  >
                    Editar
                  </button>
                  <button
                    type="button"
                    disabled={loading || Boolean(saving)}
                    onClick={() => onDelete(auto)}
                    className="rounded-lg border border-rose-200 dark:border-rose-500/30 bg-rose-50/50 dark:bg-rose-500/10 px-3 py-1.5 text-xs font-semibold text-rose-600 dark:text-rose-400 transition hover:bg-rose-100 dark:hover:bg-rose-500/20 disabled:opacity-50"
                  >
                    Eliminar
                  </button>
                </div>
              </div>
            </div>
          ))
        ) : (
          <div className="px-6 py-12 text-center">
            <p className="font-semibold text-slate-900 dark:text-white">
              {searchValue.trim() || estado !== 'Todos' ? 'No encontramos autos' : 'Aún no hay autos publicados'}
            </p>
            <p className="mt-2 text-sm text-slate-500 dark:text-dm-400">
              {searchValue.trim() || estado !== 'Todos'
                ? 'Probá con otra marca, modelo, año o estado.'
                : 'Crea el primer vehículo desde el formulario superior para que aparezca en el catálogo público.'}
            </p>
          </div>
        )}
      </div>

      {/* DESKTOP TABLE VIEW (>= md) */}
      <div className="hidden md:block overflow-x-auto">
        <table className="w-full min-w-[760px] text-left text-sm">
          <thead className="border-b border-slate-100 dark:border-dm-800 bg-slate-50/80 dark:bg-dm-900/80 text-xs font-semibold uppercase tracking-[0.16em] text-slate-500 dark:text-dm-400">
            <tr>
              <th className="px-6 py-4">Vehículo</th>
              <th className="px-6 py-4">Año</th>
              <th className="px-6 py-4">Kilómetros</th>
              <th className="px-6 py-4">Estado</th>
              <th className="px-6 py-4">Precio</th>
              <th className="px-6 py-4 text-center">Fotos</th>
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
                  <td className="px-6 py-3.5 align-middle">
                    <div className="flex items-center gap-3">
                      <div className="h-12 w-16 shrink-0 overflow-hidden rounded-xl border border-slate-200/60 dark:border-dm-700 bg-slate-100 dark:bg-dm-800">
                        {auto.fotos?.[0] ? (
                          <img
                            src={auto.fotos[0]}
                            alt={`${auto.marca} ${auto.modelo}`}
                            className="h-full w-full object-cover"
                            loading="lazy"
                          />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center text-xs text-slate-400 dark:text-dm-500">
                            Sin foto
                          </div>
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="font-bold text-slate-900 dark:text-white truncate max-w-[200px] lg:max-w-[260px] 2xl:max-w-[440px]">
                          {auto.marca} {auto.modelo}
                        </p>
                        <AdminDescription description={auto.descripcion} />
                      </div>
                    </div>
                  </td>
                  <td className="px-6 py-3.5 align-middle font-semibold text-slate-700 dark:text-dm-200">
                    {auto.anio}
                  </td>
                  <td className="px-6 py-3.5 align-middle">
                    <span className="inline-flex rounded-full bg-slate-100 dark:bg-dm-800 px-3 py-1 text-xs font-semibold text-slate-600 dark:text-dm-300">
                      <MileageDisplay value={auto.kilometros} estado={auto.estado} />
                    </span>
                  </td>
                  <td className="px-6 py-3.5 align-middle">
                    <span className="rounded-full bg-slate-100 dark:bg-dm-800 px-3 py-1 text-xs font-semibold text-slate-800 dark:text-white">
                      {auto.estado}
                    </span>
                  </td>

                  <td className="px-6 py-3.5 align-middle">
                    <PriceDisplay
                      precioUSD={auto.precio}
                      precioARS={auto.precio_ars}
                      primaryClassName="text-sm font-bold text-accent-600 dark:text-accent-400"
                      secondaryClassName="mt-0.5 text-xs font-medium text-slate-500 dark:text-dm-400"
                    />
                  </td>

                  <td className="px-6 py-3.5 align-middle text-center text-slate-500 dark:text-dm-400">
                    {auto.fotos?.length ?? 0}
                  </td>
                  <td className="px-6 py-3.5 align-middle text-right">
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => onEdit(auto)}
                        className="rounded-xl border border-slate-200 dark:border-dm-700 bg-white dark:bg-dm-900 px-3.5 py-1.5 text-xs font-semibold text-slate-700 dark:text-dm-200 transition hover:border-slate-300 dark:hover:border-dm-500 hover:text-slate-900 dark:hover:text-white"
                      >
                        Editar
                      </button>
                      <button
                        type="button"
                        disabled={loading || Boolean(saving)}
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
                  <p className="font-semibold text-slate-900 dark:text-white">
                    {searchValue.trim() || estado !== 'Todos' ? 'No encontramos autos' : 'Aún no hay autos publicados'}
                  </p>
                  <p className="mt-2 text-sm text-slate-500 dark:text-dm-400">
                    {searchValue.trim() || estado !== 'Todos'
                      ? 'Probá con otra marca, modelo, año o estado.'
                      : 'Crea el primer vehículo desde el formulario superior para que aparezca en el catálogo público.'}
                  </p>
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination */}
      <Pagination
        page={currentPage}
        totalPages={totalPages}
        hasMore={pagination?.hasMore}
        loading={loading || Boolean(saving)}
        onPageChange={onPageChange}
        variant="table"
      />
    </div>
  );
}
