import { useEffect } from 'react';
import { Loader2, Trash2, X } from 'lucide-react';

export default function DeleteCarModal({ car, isDeleting, isPermanent = false, onClose, onConfirm }) {
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && !isDeleting) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose, isDeleting]);

  if (!car) return null;

  const photo = car.fotos?.[0] || '';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="delete-dialog-title"
    >
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-slate-950/60 backdrop-blur-sm transition-opacity animate-in fade-in"
        onClick={() => !isDeleting && onClose()}
      />

      {/* Modal Dialog */}
      <div className="relative w-full max-w-md rounded-3xl bg-white dark:bg-dm-950 border border-slate-200 dark:border-dm-800 p-6 sm:p-7 shadow-2xl transition-all animate-in zoom-in-95 duration-150">
        
        {/* Top bar with Danger Icon and Close Button */}
        <div className="flex items-start justify-between gap-4">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-rose-50 dark:bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-100 dark:border-rose-500/20">
            <Trash2 className="h-6 w-6 stroke-[2]" />
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={isDeleting}
            className="rounded-full p-2 text-slate-400 hover:bg-slate-100 dark:hover:bg-dm-800 dark:text-dm-400 dark:hover:text-white transition focus:outline-none disabled:opacity-50"
            aria-label="Cerrar ventana"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Text Content */}
        <div className="mt-4">
          <h3 id="delete-dialog-title" className="text-xl font-bold text-slate-950 dark:text-white">
            {isPermanent ? '¿Eliminar vehículo definitivamente?' : '¿Mover vehículo a la papelera?'}
          </h3>
          <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-dm-300">
            {isPermanent
              ? 'Esta acción es irreversible. La unidad y todas sus fotografías serán eliminadas definitivamente de la base de datos y del almacenamiento.'
              : 'El vehículo se trasladará a la papelera de reciclaje durante 30 días, tras los cuales se eliminará automáticamente. Podrás restaurarlo en cualquier momento durante ese plazo.'}
          </p>
        </div>

        {/* Vehicle Preview Card */}
        <div className="my-5 flex items-center gap-3.5 rounded-2xl border border-slate-200/80 dark:border-dm-800 bg-slate-50 dark:bg-dm-900/60 p-3">
          <img
            src={photo}
            alt={`${car.marca} ${car.modelo}`}
            className="h-14 w-20 rounded-xl object-cover border border-slate-200/80 dark:border-dm-700 shrink-0 bg-slate-100 dark:bg-dm-800"
          />
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-bold uppercase tracking-wider text-accent-600 dark:text-accent-400">
              {car.marca}
            </p>
            <p className="text-base font-bold text-slate-900 dark:text-white truncate">
              {car.modelo}
            </p>
            <p className="text-xs text-slate-500 dark:text-dm-400 mt-0.5">
              Año {car.anio} • {car.estado}
            </p>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex items-center gap-3 pt-2">
          <button
            type="button"
            onClick={onClose}
            disabled={isDeleting}
            className="flex-1 rounded-xl border border-slate-200 dark:border-dm-700 bg-white dark:bg-dm-900 py-2.5 px-4 text-sm font-semibold text-slate-700 dark:text-dm-200 hover:bg-slate-50 dark:hover:bg-dm-800 transition disabled:opacity-50"
          >
            Cancelar
          </button>
          
          <button
            type="button"
            onClick={onConfirm}
            disabled={isDeleting}
            className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-rose-600 hover:bg-rose-700 py-2.5 px-4 text-sm font-semibold text-white shadow-md shadow-rose-600/20 transition hover:-translate-y-0.5 focus:outline-none focus:ring-4 focus:ring-rose-200 dark:focus:ring-rose-900/40 disabled:opacity-50"
          >
            {isDeleting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Eliminando...</span>
              </>
            ) : (
              <>
                <Trash2 className="h-4 w-4" />
                <span>Eliminar</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
