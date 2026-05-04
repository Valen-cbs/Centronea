import { Search, X } from 'lucide-react';
import { useState } from 'react';
import MileageDisplay from '../MileageDisplay.jsx';
import PriceDisplay from '../PriceDisplay.jsx';

const DESCRIPTION_PREVIEW_LIMIT = 150;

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
  onSearchChange,
}) {
  const hasSearch = searchValue.trim().length > 0;

  return (
    <div className="glass-panel overflow-hidden">
      <div className="flex flex-col gap-4 border-b border-slate-100 px-6 py-5 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h2 className="text-xl font-semibold text-slate-900">Autos publicados</h2>
          <p className="mt-1 text-sm text-slate-500">
            {hasSearch
              ? `${autos.length} resultado${autos.length === 1 ? '' : 's'} encontrado${
                  autos.length === 1 ? '' : 's'
                }.`
              : 'Gestiona el inventario visible en el catálogo principal.'}
          </p>
        </div>

        <div className="relative w-full lg:max-w-md">
          <label htmlFor="admin-auto-search" className="sr-only">
            Buscar autos
          </label>
          <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            id="admin-auto-search"
            type="search"
            value={searchValue}
            onChange={(event) => onSearchChange?.(event.target.value)}
            placeholder="Buscar por marca, modelo, año, estado..."
            autoComplete="off"
            className="h-12 w-full rounded-2xl border border-slate-200 bg-white py-3 pl-12 pr-11 text-sm text-slate-800 outline-none transition focus:border-accent-400 focus:ring-4 focus:ring-accent-100"
          />
          {hasSearch && (
            <button
              type="button"
              onClick={() => onSearchChange?.('')}
              aria-label="Borrar busqueda"
              className="absolute right-2 top-1/2 inline-flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 focus:outline-none focus:ring-2 focus:ring-brand-200"
            >
              <X className="h-4 w-4" />
            </button>
          )}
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

                  {/* --- CELDA DE PRECIO ACTUALIZADA --- */}
                  <td className="px-6 py-5">
                    <PriceDisplay
                      precioUSD={auto.precio}
                      precioARS={auto.precio_ars}
                      primaryClassName="text-base font-bold text-accent-600"
                      secondaryClassName="mt-1 text-xs font-medium text-slate-500"
                    />
                  </td>
                  {/* ----------------------------------- */}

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
    </div>
  );
}
