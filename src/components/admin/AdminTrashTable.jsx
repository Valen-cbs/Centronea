import { RotateCcw, Trash2, Clock, AlertTriangle, ArrowLeft } from 'lucide-react';
import PriceDisplay from '../PriceDisplay.jsx';
import MileageDisplay from '../MileageDisplay.jsx';
import Pagination from '../Pagination.jsx';

function getDaysRemaining(deletedAt) {
  if (!deletedAt) return 30;
  const deletedTime = new Date(deletedAt).getTime();
  const expireTime = deletedTime + 30 * 24 * 60 * 60 * 1000;
  const diffMs = expireTime - Date.now();
  const diffDays = Math.ceil(diffMs / (24 * 60 * 60 * 1000));
  return Math.max(0, diffDays);
}

function formatDeletedDate(deletedAt) {
  if (!deletedAt) return 'Recientemente';
  try {
    const d = new Date(deletedAt);
    return d.toLocaleDateString('es-AR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return 'Recientemente';
  }
}

export default function AdminTrashTable({
  autos = [],
  onRestore,
  onPermanentDelete,
  onEmptyTrash,
  onBack,
  saving = false,
  pagination,
  onPageChange,
}) {
  const totalTrash = pagination?.total ?? autos.length;

  return (
    <div className="glass-panel overflow-hidden">
      {/* Encabezado de la Papelera */}
      <div className="flex items-center justify-between gap-3 border-b border-slate-100 dark:border-dm-800 p-3.5 sm:p-5">
        <div className="flex items-center gap-2.5 sm:gap-3">
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center justify-center h-8 w-8 sm:h-9 sm:w-9 rounded-xl text-slate-500 hover:text-slate-900 dark:text-dm-400 dark:hover:text-white bg-slate-100 hover:bg-slate-200/80 dark:bg-dm-800 dark:hover:bg-dm-700 border border-slate-200/80 dark:border-dm-700/80 transition-colors cursor-pointer touch-manipulation shrink-0"
              title="Volver a autos publicados"
              aria-label="Volver a autos publicados"
            >
              <ArrowLeft className="h-4 w-4 stroke-[2]" />
            </button>
          )}

          <div className="flex items-center gap-2 sm:gap-2.5">
            <div className="flex h-8 w-8 sm:h-9 sm:w-9 items-center justify-center rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20 shrink-0">
              <Trash2 className="h-4 w-4 sm:h-4.5 sm:w-4.5" />
            </div>
            <h2 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white">
              Papelera
            </h2>
            <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold bg-slate-100 dark:bg-dm-800 text-slate-600 dark:text-dm-300 border border-slate-200 dark:border-dm-700">
              30 días
            </span>
            {totalTrash > 0 && (
              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold bg-amber-50 dark:bg-amber-500/10 text-amber-700 dark:text-amber-400 border border-amber-200 dark:border-amber-500/30">
                {totalTrash} {totalTrash === 1 ? 'auto' : 'autos'}
              </span>
            )}
          </div>
        </div>

        {autos.length > 0 && (
          <div className="shrink-0">
            <button
              type="button"
              onClick={onEmptyTrash}
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 sm:px-3.5 sm:py-2 rounded-xl text-xs sm:text-sm font-semibold text-rose-700 dark:text-rose-400 bg-rose-50 dark:bg-rose-500/10 hover:bg-rose-100 dark:hover:bg-rose-500/20 border border-rose-200 dark:border-rose-500/30 transition-all cursor-pointer disabled:opacity-50 touch-manipulation"
              title="Vaciar papelera"
            >
              <Trash2 className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
              <span>Vaciar papelera</span>
            </button>
          </div>
        )}
      </div>

      {autos.length === 0 ? (
        <div className="py-12 sm:py-16 text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20">
            <Trash2 className="h-5 w-5 stroke-[1.8]" />
          </div>
          <h3 className="text-base sm:text-lg font-semibold text-slate-900 dark:text-white">
            Papelera vacía
          </h3>
          <p className="mt-1 text-xs sm:text-sm text-slate-500 dark:text-dm-400">
            No hay vehículos eliminados.
          </p>
        </div>
      ) : (
        <>
          {/* Vista Desktop (Tabla) */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-100 dark:border-dm-800 text-xs font-semibold text-slate-400 dark:text-dm-500 uppercase tracking-wider bg-slate-50/50 dark:bg-dm-900/50">
                  <th className="py-3 px-4">Vehículo</th>
                  <th className="py-3 px-4">Precio</th>
                  <th className="py-3 px-4">Eliminado el</th>
                  <th className="py-3 px-4">Retención</th>
                  <th className="py-3 px-4 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-dm-800/60">
                {autos.map((auto) => {
                  const daysLeft = getDaysRemaining(auto.deleted_at);
                  const isExpiringSoon = daysLeft <= 5;
                  const photo = auto.fotos?.[0];

                  return (
                    <tr
                      key={auto.id}
                      className="hover:bg-slate-50/70 dark:hover:bg-dm-800/30 transition-colors"
                    >
                      {/* Vehículo */}
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-3">
                          <div className="h-12 w-16 shrink-0 rounded-lg overflow-hidden bg-slate-100 dark:bg-dm-800 border border-slate-200/80 dark:border-dm-700/80">
                            {photo ? (
                              <img
                                src={photo}
                                alt={`${auto.marca} ${auto.modelo}`}
                                className="h-full w-full object-cover"
                                loading="lazy"
                              />
                            ) : (
                              <div className="h-full w-full flex items-center justify-center text-slate-400 text-xs">
                                Sin foto
                              </div>
                            )}
                          </div>
                          <div className="min-w-0">
                            <h3 className="font-bold text-slate-900 dark:text-white truncate">
                              {auto.marca} {auto.modelo}
                            </h3>
                            <div className="flex items-center gap-2 mt-0.5 text-xs text-slate-500 dark:text-dm-400">
                              <span>{auto.anio}</span>
                              <span>•</span>
                              <MileageDisplay kilometros={auto.kilometros} />
                            </div>
                          </div>
                        </div>
                      </td>

                      {/* Precio */}
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <PriceDisplay
                          precio={auto.precio}
                          precioArs={auto.precio_ars}
                          className="font-semibold text-slate-900 dark:text-white"
                        />
                      </td>

                      {/* Fecha de eliminación */}
                      <td className="py-3.5 px-4 whitespace-nowrap text-xs text-slate-500 dark:text-dm-400">
                        {formatDeletedDate(auto.deleted_at)}
                      </td>

                      {/* Tiempo de retención restante */}
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold border ${
                            isExpiringSoon
                              ? 'bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/30'
                              : 'bg-slate-100 dark:bg-dm-800 text-slate-600 dark:text-dm-400 border-slate-200 dark:border-dm-700'
                          }`}
                        >
                          {isExpiringSoon ? (
                            <AlertTriangle className="h-3 w-3 text-amber-600 dark:text-amber-400 shrink-0" />
                          ) : (
                            <Clock className="h-3 w-3 text-slate-400 shrink-0" />
                          )}
                          {daysLeft === 0 ? 'Purga inminente' : `${daysLeft} día${daysLeft === 1 ? '' : 's'} restante${daysLeft === 1 ? '' : 's'}`}
                        </span>
                      </td>

                      {/* Acciones */}
                      <td className="py-3.5 px-4 whitespace-nowrap text-right">
                        <div className="inline-flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => onRestore?.(auto)}
                            disabled={saving}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium text-slate-700 dark:text-dm-300 hover:text-slate-900 dark:hover:text-white bg-slate-100 dark:bg-dm-800 hover:bg-slate-200 dark:hover:bg-dm-700 border border-slate-200 dark:border-dm-700 transition cursor-pointer disabled:opacity-50 touch-manipulation"
                            title="Restaurar al catálogo activo"
                          >
                            <RotateCcw className="h-3.5 w-3.5" />
                            Restaurar
                          </button>

                          <button
                            type="button"
                            onClick={() => onPermanentDelete?.(auto)}
                            disabled={saving}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium text-rose-600 dark:text-rose-400 hover:text-rose-700 dark:hover:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-500/10 border border-transparent hover:border-rose-200 dark:hover:border-rose-500/30 transition cursor-pointer disabled:opacity-50 touch-manipulation"
                            title="Eliminar permanentemente de la base de datos"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            Eliminar
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Vista Mobile (Tarjetas) */}
          <div className="md:hidden divide-y divide-slate-100 dark:divide-dm-800/60">
            {autos.map((auto) => {
              const daysLeft = getDaysRemaining(auto.deleted_at);
              const isExpiringSoon = daysLeft <= 5;
              const photo = auto.fotos?.[0];

              return (
                <div key={auto.id} className="p-3.5 space-y-3">
                  <div className="flex gap-3">
                    <div className="h-16 w-20 shrink-0 rounded-xl overflow-hidden bg-slate-100 dark:bg-dm-800 border border-slate-200/80 dark:border-dm-700/80">
                      {photo ? (
                        <img
                          src={photo}
                          alt={`${auto.marca} ${auto.modelo}`}
                          className="h-full w-full object-cover"
                          loading="lazy"
                        />
                      ) : (
                        <div className="h-full w-full flex items-center justify-center text-slate-400 text-xs">
                          Sin foto
                        </div>
                      )}
                    </div>

                    <div className="min-w-0 flex-1">
                      <h3 className="font-bold text-slate-900 dark:text-white truncate text-base">
                        {auto.marca} {auto.modelo}
                      </h3>
                      <div className="flex items-center gap-2 mt-0.5 text-xs text-slate-500 dark:text-dm-400">
                        <span>{auto.anio}</span>
                        <span>•</span>
                        <MileageDisplay kilometros={auto.kilometros} />
                      </div>
                      <div className="mt-1">
                        <PriceDisplay
                          precio={auto.precio}
                          precioArs={auto.precio_ars}
                          className="font-bold text-slate-900 dark:text-white text-sm"
                        />
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between text-xs text-slate-500 dark:text-dm-400 pt-1">
                    <span>Eliminado: {formatDeletedDate(auto.deleted_at)}</span>
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold border ${
                        isExpiringSoon
                          ? 'bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/30'
                          : 'bg-slate-100 dark:bg-dm-800 text-slate-600 dark:text-dm-400 border-slate-200 dark:border-dm-700'
                      }`}
                    >
                      {daysLeft === 0 ? 'Purga inminente' : `${daysLeft}d restantes`}
                    </span>
                  </div>

                  <div className="flex items-center gap-2 pt-1 border-t border-slate-100 dark:border-dm-800/40">
                    <button
                      type="button"
                      onClick={() => onRestore?.(auto)}
                      disabled={saving}
                      className="flex-1 min-h-[38px] inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold text-slate-800 dark:text-dm-200 bg-slate-100 dark:bg-dm-800 hover:bg-slate-200 dark:hover:bg-dm-700 border border-slate-200 dark:border-dm-700 transition cursor-pointer disabled:opacity-50 touch-manipulation"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      Restaurar
                    </button>

                    <button
                      type="button"
                      onClick={() => onPermanentDelete?.(auto)}
                      disabled={saving}
                      className="flex-1 min-h-[38px] inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-500/10 hover:bg-rose-100 dark:hover:bg-rose-500/20 border border-rose-200 dark:border-rose-500/30 transition cursor-pointer disabled:opacity-50 touch-manipulation"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Eliminar
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Paginación */}
          {pagination && pagination.totalPages > 1 && (
            <div className="p-3.5 sm:p-5 border-t border-slate-100 dark:border-dm-800 flex justify-center">
              <Pagination
                page={pagination.page}
                totalPages={pagination.totalPages}
                onPageChange={onPageChange}
              />
            </div>
          )}
        </>
      )}
    </div>
  );
}
