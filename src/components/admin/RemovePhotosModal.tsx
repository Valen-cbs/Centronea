import { vehiclePhotoUrls } from '../../lib/photoDisplayUrl.js';
import { useEffect, useId, useRef } from 'react';
import { createPortal } from 'react-dom';
import { Trash2 } from 'lucide-react';
import { useDialogFocus } from '../../hooks/useDialogFocus.js';

export default function RemovePhotosModal({ photos, disabled = false, onClose, onConfirm }: {
  photos: { id: string; url?: string; isNew?: boolean }[];
  disabled?: boolean;
  onClose: () => void;
  onConfirm: () => void;
}) {
  const dialogRef = useRef<HTMLElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  const descriptionId = useId();
  useDialogFocus({ isOpen: true, dialogRef, onClose, initialFocusRef: cancelRef });
  useEffect(() => {
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = overflow; };
  }, []);
  const count = photos.length;
  return createPortal(
    <div className="admin-ui fixed inset-0 z-[10000] flex items-center justify-center bg-zinc-950/60 px-4 py-[max(1rem,env(safe-area-inset-top),env(safe-area-inset-bottom))]"
      onClick={event => { if (event.target === event.currentTarget) onClose(); }}>
      <section ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby={titleId} aria-describedby={descriptionId}
        tabIndex={-1} className="relative max-h-[calc(100dvh-2rem)] w-full max-w-sm overflow-y-auto rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl outline-none dark:border-dm-700 dark:bg-dm-950 sm:p-6">
        <div className="mb-4 flex h-9 w-9 items-center justify-center rounded-xl bg-rose-50 text-rose-600 dark:bg-rose-500/10 dark:text-rose-400">
          <Trash2 className="h-4 w-4" aria-hidden="true" />
        </div>
        <h2 id={titleId} className="text-base font-semibold text-slate-950 dark:text-white">
          {count === 1 ? '¿Eliminar esta foto?' : `¿Eliminar ${count} fotos?`}
        </h2>
        <p id={descriptionId} className="mt-2 text-sm leading-relaxed text-slate-500 dark:text-dm-300">
          {count === 1 ? 'Se quitará del formulario.' : 'Se quitarán del formulario.'} El cambio se confirmará al guardar el vehículo.
        </p>
        <div className="mt-4 flex items-center gap-2" aria-hidden="true">
          {photos.slice(0, 3).map(photo => <img key={`${photo.isNew}:${photo.id}`} src={photo.url ? vehiclePhotoUrls.thumbnail(photo.url) : undefined} alt=""
            className="h-14 w-16 rounded-lg border border-slate-200 object-cover dark:border-dm-700" />)}
          {count > 3 && <span className="text-xs text-slate-500 dark:text-dm-400">+{count - 3}</span>}
        </div>
        <div className="mt-5 flex gap-2">
          <button ref={cancelRef} type="button" onClick={onClose}
            className="min-h-10 min-w-0 flex-1 rounded-xl border border-slate-200 px-3 text-sm font-semibold text-slate-700 touch-manipulation hover:bg-slate-50 dark:border-dm-700 dark:text-dm-200 dark:hover:bg-dm-800">Cancelar</button>
          <button type="button" onClick={onConfirm} disabled={disabled || !count}
            className="min-h-10 min-w-0 flex-1 rounded-xl bg-rose-600 px-3 text-sm font-semibold text-white touch-manipulation hover:bg-rose-700 disabled:opacity-50">Eliminar</button>
        </div>
      </section>
    </div>, document.body,
  );
}
