import { useRef } from 'react';
import { useDialogFocus } from '../../hooks/useDialogFocus.js';
import { Loader2, Save } from 'lucide-react';

export default function UnsavedChangesModal({
  isOpen,
  isSaving = false,
  onClose,
  onDiscard,
  onSaveAndExit = null,
}: {
  isOpen: boolean;
  isSaving?: boolean;
  onClose: () => void;
  onDiscard: () => void;
  onSaveAndExit?: (() => void) | null;
}) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const continueRef = useRef<HTMLButtonElement>(null);
  useDialogFocus({ isOpen, dialogRef, onClose, canClose: !isSaving, initialFocusRef: continueRef });

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[10000] flex items-center justify-center p-4"
      ref={dialogRef}
      tabIndex={-1}
      role="dialog"
      aria-modal="true"
      aria-labelledby="unsaved-dialog-title"
    >
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-slate-950/60 backdrop-blur-sm transition-opacity animate-in fade-in"
        onClick={() => !isSaving && onClose()}
      />

      {/* Modal Dialog Compacto */}
      <div className="admin-modal-card max-h-[calc(100dvh-2rem)] overflow-y-auto relative w-full max-w-sm sm:max-w-md rounded-2xl bg-white dark:bg-dm-950 border border-slate-200 dark:border-dm-800 p-5 sm:p-6 shadow-xl transition-all animate-in zoom-in-95 duration-150">
        <h2 id="unsaved-dialog-title" className="text-lg font-semibold text-slate-900 dark:text-white">
          ¿Guardar antes de salir?
        </h2>
        <p className="mt-2 mb-5 text-sm text-slate-500 dark:text-dm-400">Tenés cambios sin guardar. Elegí cómo querés continuar.</p>
        {/* Botones de acción compactos alineados al estándar del admin */}
        <div className="admin-modal-actions">
          <button
            type="button"
            onClick={onDiscard}
            disabled={isSaving}
            className="min-h-[38px] touch-manipulation rounded-xl border border-rose-200/80 dark:border-rose-900/40 bg-rose-50/60 dark:bg-rose-950/20 px-3 py-1.5 sm:py-2 text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-100/70 dark:hover:bg-rose-900/30 transition cursor-pointer text-center whitespace-nowrap"
          >
            Salir sin guardar
          </button>

          <button
            type="button"
            onClick={onClose}
            ref={continueRef}
            disabled={isSaving}
            className="min-h-[38px] touch-manipulation rounded-xl border border-slate-200 dark:border-dm-700 bg-white dark:bg-dm-900 px-3 py-1.5 sm:py-2 text-xs font-semibold text-slate-700 dark:text-dm-200 hover:bg-slate-50 dark:hover:bg-dm-800 transition cursor-pointer text-center whitespace-nowrap"
          >
            Continuar editando
          </button>

          {onSaveAndExit && <button
            type="button"
            onClick={onSaveAndExit}
            disabled={isSaving}
            className="min-h-[38px] touch-manipulation inline-flex items-center justify-center gap-1.5 rounded-xl bg-accent-500 hover:bg-accent-600 px-3.5 py-1.5 sm:py-2 text-xs font-semibold text-white dark:text-dm-950 shadow-sm shadow-accent-500/20 transition active:scale-95 disabled:opacity-50 cursor-pointer text-center whitespace-nowrap"
          >
            {isSaving ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>Guardando...</span>
              </>
            ) : (
              <>
                <Save className="w-3.5 h-3.5" />
                <span>Guardar y salir</span>
              </>
            )}
          </button>}
        </div>
      </div>
    </div>
  );
}
