import { RotateCcw, Trash2, Clock, AlertTriangle, ArrowLeft } from 'lucide-react';
import PriceDisplay from '../PriceDisplay.jsx';
import Pagination from '../Pagination.jsx';

function getDaysRemaining(deletedAt, retentionDays = 30) {
  if (!deletedAt) return retentionDays;
  const deletedTime = new Date(deletedAt).getTime();
  if (Number.isNaN(deletedTime)) return retentionDays;
  const expireTime = deletedTime + retentionDays * 24 * 60 * 60 * 1000;
  const diffMs = expireTime - Date.now();
  const diffDays = Math.ceil(diffMs / (24 * 60 * 60 * 1000));
  return Math.max(0, diffDays);
}

function formatDeletedDate(deletedAt) {
  if (!deletedAt) return 'Recientemente';
  try {
    const d = new Date(deletedAt);
    if (Number.isNaN(d.getTime())) return 'Recientemente';
    return d.toLocaleDateString('es-AR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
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
      {/* ===== CABECERA MÓVIL (< sm) ===== */}
      <div className="sm:hidden border-b border-slate-100 dark:border-dm-800">
        <div className="flex items-center justify-between gap-2 p-3 bg-white/95 dark:bg-dm-900/90">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-dm-700 bg-slate-50 dark:bg-dm-800 px-2.5 py-1 text-xs font-semibold text-slate-700 dark:text-dm-200 shadow-xs hover:bg-slate-100 dark:hover:bg-dm-700 active:scale-95 transition cursor-pointer shrink-0"
            title="Volver a autos publicados"
            aria-label="Volver a autos publicados"
          >
            <ArrowLeft className="w-3.5 h-3.5 text-slate-500 dark:text-dm-400" />
            <span>Volver</span>
          </button>

          <div className="flex items-center gap-1.5 min-w-0">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white truncate">
              Papelera
            </h2>
            {totalTrash > 0 && (
              <span className="inline-flex items-center px-1.5 py-0.5 rounded-full text-[11px] font-semibold bg-amber-50 dark:bg-amber-500/10 text-amber-700 dark:text-amber-400 border border-amber-200 dark:border-amber-500/30 shrink-0">
                {totalTrash}
              </span>
            )}
          </div>

          {autos.length > 0 && (
            <button
              type="button"
              onClick={onEmptyTrash}
              disabled={saving}
              className="inline-flex items-center gap-1 rounded-lg bg-rose-50 dark:bg-rose-500/10 text-rose-700 dark:text-rose-400 border border-rose-200 dark:border-rose-500/30 px-2.5 py-1 text-xs font-semibold active:scale-95 transition disabled:opacity-50 cursor-pointer shrink-0"
              title="Vaciar papelera"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Vaciar</span>
            </button>
          )}
        </div>

        {/* Banner informativo de retención móvil en 1 renglón */}
        <div className="flex items-center gap-1.5 px-3 py-1.5 bg-amber-500/5 dark:bg-amber-500/10 border-t border-amber-500/15 text-[11px] text-amber-800 dark:text-amber-300">
          <Clock className="w-3 h-3 text-amber-600 dark:text-amber-400 shrink-0" />
          <span className="truncate">
            Se conservan 30 días antes de purgarse definitivamente.
          </span>
        </div>
      </div>

      {/* ===== CABECERA DESKTOP (>= sm) ===== */}
      <div className="hidden sm:block border-b border-slate-100 dark:border-dm-800 p-4 lg:p-5">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            {onBack && (
              <button
                type="button"
                onClick={onBack}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-dm-700 bg-white dark:bg-dm-800 px-3 py-1.5 text-xs sm:text-sm font-semibold text-slate-700 dark:text-dm-200 shadow-xs hover:bg-slate-50 dark:hover:bg-dm-700 transition cursor-pointer shrink-0"
                title="Volver a autos publicados"
                aria-label="Volver a autos publicados"
              >
                <ArrowLeft className="w-4 h-4 text-slate-500 dark:text-dm-400" />
                <span>Volver</span>
              </button>
            )}

            <div>
              <div className="flex items-center gap-2">
                <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20 shrink-0">
                  <Trash2 className="h-4 w-4" />
                </div>
                <h2 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white">
                  Papelera de reciclaje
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
              <p className="mt-0.5 text-xs text-slate-500 dark:text-dm-400 truncate">
                Los autos eliminados se conservan 30 días antes de su purga definitiva.
              </p>
            </div>
          </div>

          {autos.length > 0 && (
            <div className="shrink-0">
              <button
                type="button"
                onClick={onEmptyTrash}
                disabled={saving}
                className="inline-flex items-center gap-1.5 rounded-xl bg-rose-50 dark:bg-rose-500/10 hover:bg-rose-100 dark:hover:bg-rose-500/20 px-3.5 py-1.5 text-xs sm:text-sm font-semibold text-rose-700 dark:text-rose-400 border border-rose-200 dark:border-rose-500/30 shadow-xs active:scale-95 transition cursor-pointer disabled:opacity-50"
                title="Vaciar papelera"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Vaciar papelera</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* ===== CONTENIDO ===== */}
      {autos.length === 0 ? (
        <div className="py-12 sm:py-16 text-center px-4">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20">
            <Trash2 className="h-6 w-6 stroke-[1.8]" />
          </div>
          <h3 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
            La papelera está vacía
          </h3>
          <p className="mt-1 text-xs sm:text-sm text-slate-500 dark:text-dm-400 max-w-sm mx-auto">
            No hay vehículos eliminados en este momento.
          </p>
          {onBack && (
            <div className="mt-4">
              <button
                type="button"
                onClick={onBack}
                className="inline-flex items-center gap-2 rounded-xl border border-slate-200 dark:border-dm-700 bg-white dark:bg-dm-800 px-4 py-2 text-xs sm:text-sm font-semibold text-slate-700 dark:text-dm-200 shadow-xs hover:bg-slate-50 dark:hover:bg-dm-700 transition cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4 text-slate-500 dark:text-dm-400" />
                <span>Volver a autos publicados</span>
              </button>
            </div>
          )}
        </div>
      ) : (
        <>
          {/* ===== VISTA DESKTOP (Tabla >= md) ===== */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm min-w-[760px]">
              <thead>
                <tr className="border-b border-slate-100 dark:border-dm-800 text-xs font-semibold text-slate-500 dark:text-dm-400 uppercase tracking-[0.16em] bg-slate-50/80 dark:bg-dm-900/80">
                  <th className="py-3.5 px-6">Vehículo</th>
                  <th className="py-3.5 px-6">Precio</th>
                  <th className="py-3.5 px-6">Eliminado el</th>
                  <th className="py-3.5 px-6">Retención</th>
                  <th className="py-3.5 px-6 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-dm-800">
                {autos.map((auto) => {
                  const daysLeft = getDaysRemaining(auto.deleted_at);
                  const isExpiringSoon = daysLeft <= 5;
                  const photo = auto.fotos?.[0];

                  return (
                    <tr
                      key={auto.id}
                      className="hover:bg-slate-50/60 dark:hover:bg-dm-800/30 transition-colors"
                    >
                      {/* Vehículo: Solo marca, modelo y año */}
                      <td className="py-3 px-6 align-middle">
                        <div className="flex items-center gap-3">
                          <div className="h-11 w-14 shrink-0 overflow-hidden rounded-xl border border-slate-200/60 dark:border-dm-700 bg-slate-100 dark:bg-dm-800">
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
                            <p className="font-bold text-slate-900 dark:text-white truncate max-w-[220px] lg:max-w-[280px]">
                              {auto.marca} {auto.modelo}
                            </p>
                            <p className="text-xs text-slate-500 dark:text-dm-400">
                              Año {auto.anio}
                            </p>
                          </div>
                        </div>
                      </td>

                      {/* Precio */}
                      <td className="py-3 px-6 align-middle whitespace-nowrap">
                        <PriceDisplay
                          precioUSD={auto.precio}
                          precioARS={auto.precio_ars}
                          primaryClassName="text-sm font-bold text-accent-600 dark:text-accent-400"
                          secondaryClassName="text-xs font-medium text-slate-500 dark:text-dm-400"
                        />
                      </td>

                      {/* Fecha de eliminación (sin hora) */}
                      <td className="py-3 px-6 align-middle whitespace-nowrap text-xs text-slate-600 dark:text-dm-300">
                        {formatDeletedDate(auto.deleted_at)}
                      </td>

                      {/* Tiempo de retención restante */}
                      <td className="py-3 px-6 align-middle whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold border ${
                            isExpiringSoon
                              ? 'bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/30'
                              : 'bg-slate-100 dark:bg-dm-800 text-slate-600 dark:text-dm-300 border-slate-200 dark:border-dm-700'
                          }`}
                        >
                          {isExpiringSoon ? (
                            <AlertTriangle className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                          ) : (
                            <Clock className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                          )}
                          {daysLeft === 0
                            ? 'Purga inminente'
                            : `${daysLeft} día${daysLeft === 1 ? '' : 's'} restante${daysLeft === 1 ? '' : 's'}`}
                        </span>
                      </td>

                      {/* Acciones */}
                      <td className="py-3 px-6 align-middle whitespace-nowrap text-right">
                        <div className="inline-flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => onRestore?.(auto)}
                            disabled={saving}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold text-slate-700 dark:text-dm-200 hover:text-slate-900 dark:hover:text-white bg-slate-100 dark:bg-dm-800 hover:bg-slate-200 dark:hover:bg-dm-700 border border-slate-200 dark:border-dm-700 transition cursor-pointer disabled:opacity-50"
                            title="Restaurar al catálogo activo"
                          >
                            <RotateCcw className="h-3.5 w-3.5" />
                            <span>Restaurar</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => onPermanentDelete?.(auto)}
                            disabled={saving}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold text-rose-600 dark:text-rose-400 hover:text-rose-700 dark:hover:text-rose-300 bg-rose-50/50 dark:bg-rose-500/10 hover:bg-rose-100 dark:hover:bg-rose-500/20 border border-rose-200/80 dark:border-rose-500/30 transition cursor-pointer disabled:opacity-50"
                            title="Eliminar permanentemente de la base de datos"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            <span>Eliminar</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* ===== VISTA MÓVIL (Tarjetas compactas < md) ===== */}
          <div className="md:hidden divide-y divide-slate-100 dark:divide-dm-800">
            {autos.map((auto) => {
              const daysLeft = getDaysRemaining(auto.deleted_at);
              const isExpiringSoon = daysLeft <= 5;
              const photo = auto.fotos?.[0];

              return (
                <div key={auto.id} className="p-3 sm:p-3.5 space-y-2.5">
                  {/* Fila 1: Miniatura + Info principal compacta */}
                  <div className="flex gap-2.5 items-center">
                    <div className="h-13 w-16 shrink-0 overflow-hidden rounded-xl border border-slate-200/60 dark:border-dm-700 bg-slate-100 dark:bg-dm-800">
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

                    <div className="min-w-0 flex-1 space-y-0.5">
                      <p className="font-bold text-slate-900 dark:text-white truncate text-[14px] leading-tight">
                        {auto.marca} {auto.modelo}
                      </p>

                      <PriceDisplay
                        precioUSD={auto.precio}
                        precioARS={auto.precio_ars}
                        primaryClassName="text-sm font-bold text-accent-600 dark:text-accent-400"
                        secondaryClassName="text-xs font-medium text-slate-500 dark:text-dm-400"
                      />

                      <div className="flex items-center gap-1.5 pt-0.5">
                        <span className="rounded-md bg-slate-100 dark:bg-dm-800 px-2 py-0.5 text-[11px] font-semibold text-slate-700 dark:text-dm-200">
                          {auto.anio}
                        </span>
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold border ${
                            isExpiringSoon
                              ? 'bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/30'
                              : 'bg-slate-100 dark:bg-dm-800 text-slate-600 dark:text-dm-300 border-slate-200 dark:border-dm-700'
                          }`}
                        >
                          {isExpiringSoon ? (
                            <AlertTriangle className="h-3 w-3 text-amber-600 dark:text-amber-400 shrink-0" />
                          ) : (
                            <Clock className="h-3 w-3 text-slate-400 shrink-0" />
                          )}
                          {daysLeft === 0
                            ? 'Purga inminente'
                            : `${daysLeft}d restantes`}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Fila 2: Metadata (Eliminado solo fecha) + Acciones compactas */}
                  <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-100 dark:border-dm-800/60">
                    <span className="text-[11px] text-slate-400 dark:text-dm-400 font-medium truncate">
                      Eliminado: {formatDeletedDate(auto.deleted_at)}
                    </span>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => onRestore?.(auto)}
                        disabled={saving}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-dm-700 bg-white dark:bg-dm-900 px-2.5 py-1 text-xs font-semibold text-slate-700 dark:text-dm-200 hover:border-slate-300 dark:hover:border-dm-500 hover:text-slate-900 dark:hover:text-white active:scale-95 transition disabled:opacity-50 cursor-pointer"
                      >
                        <RotateCcw className="h-3 w-3" />
                        <span>Restaurar</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => onPermanentDelete?.(auto)}
                        disabled={saving}
                        className="inline-flex items-center gap-1 rounded-lg border border-rose-200 dark:border-rose-500/30 bg-rose-50/60 dark:bg-rose-500/10 px-2.5 py-1 text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-100 dark:hover:bg-rose-500/20 active:scale-95 transition disabled:opacity-50 cursor-pointer"
                      >
                        <Trash2 className="h-3 w-3" />
                        <span>Eliminar</span>
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* ===== PAGINACIÓN ===== */}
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
