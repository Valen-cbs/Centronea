import { useDialogFocus } from '../../hooks/useDialogFocus.js';
import { useRef } from 'react';
import { Loader2, Trash2, X, AlertTriangle } from 'lucide-react';

export default function EmptyTrashModal({ count = 0, isDeleting, onClose, onConfirm }: { count?: number; isDeleting?: boolean; onClose: () => void; onConfirm: () => void }) {
  const dialogRef = useRef<HTMLDivElement>(null);
  useDialogFocus({ isOpen: true, dialogRef, onClose, canClose: !isDeleting });

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      ref={dialogRef}
      tabIndex={-1}
      role="dialog"
      aria-modal="true"
      aria-labelledby="empty-trash-dialog-title"
    >
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-slate-950/60 backdrop-blur-sm transition-opacity animate-in fade-in"
        onClick={() => !isDeleting && onClose()}
      />

      {/* Modal Dialog */}
      <div className="admin-modal-card relative w-full max-w-md rounded-2xl bg-white dark:bg-dm-950 border border-slate-200 dark:border-dm-800 p-5 sm:p-6 shadow-2xl transition-all animate-in zoom-in-95 duration-150">
        {/* Top bar with Danger Icon and Close Button */}
        <div className="flex items-start justify-between gap-4">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-rose-50 dark:bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-100 dark:border-rose-500/20">
            <Trash2 className="h-6 w-6 stroke-[2]" />
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={isDeleting}
            className="rounded-full p-2 text-slate-400 hover:bg-slate-100 dark:hover:bg-dm-800 dark:text-dm-400 dark:hover:text-white transition focus:outline-none disabled:opacity-50 cursor-pointer"
            aria-label="Cerrar ventana"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Text Content */}
        <div className="mt-4">
          <h3 id="empty-trash-dialog-title" className="text-xl font-bold text-slate-950 dark:text-white">
            ¿Vaciar papelera de reciclaje?
          </h3>
          <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-dm-300">
            Esta acción es irreversible. Se eliminarán definitivamente {count ? `${count} vehículo${count === 1 ? '' : 's'}` : 'todos los vehículos'} de la papelera y se purgarán todas sus fotografías asociadas del almacenamiento.
          </p>
        </div>

        {/* Warning Badge */}
        <div className="mt-4 flex items-center gap-2 p-3 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-xs text-amber-700 dark:text-amber-400">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>Las fotos y datos no se podrán recuperar una vez confirmado.</span>
        </div>

        {/* Actions */}
        <div className="mt-6 flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5 sm:gap-3">
          <button
            type="button"
            onClick={onClose}
            disabled={isDeleting}
            className="w-full sm:w-auto px-5 py-2.5 rounded-xl border border-slate-200 dark:border-dm-700 bg-white dark:bg-dm-900 text-sm font-semibold text-slate-700 dark:text-dm-200 hover:bg-slate-50 dark:hover:bg-dm-800 transition focus:outline-none disabled:opacity-50 cursor-pointer"
          >
            Cancelar
          </button>

          <button
            type="button"
            onClick={onConfirm}
            disabled={isDeleting}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 dark:bg-rose-600 dark:hover:bg-rose-500 text-sm font-semibold text-white shadow-sm transition focus:outline-none disabled:opacity-50 cursor-pointer"
          >
            {isDeleting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Vaciando...
              </>
            ) : (
              'Vaciar definitivamente'
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
