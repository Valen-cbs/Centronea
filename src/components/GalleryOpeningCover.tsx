import { useLayoutEffect, useRef } from 'react';
import { catalogPhotoUrl } from '../lib/photoDisplayUrl.js';

export default function GalleryOpeningCover({ title, photo, onClose }: {
  title: string; photo?: string; onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const element = dialog.current;
    element?.showModal?.();
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { element?.close?.(); document.body.style.overflow = overflow; };
  }, []);

  return <dialog ref={dialog} aria-label={`Galería de ${title}`} onCancel={event => { event.preventDefault(); onClose(); }}
    className="fixed inset-0 m-0 h-dvh max-h-none w-full max-w-none bg-[#090909] p-0 text-white">
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between gap-3 px-3 py-2 sm:px-5">
        <span className="truncate text-sm">{title}</span>
        <button type="button" aria-label="Cerrar galería" onClick={onClose}
          className="h-11 w-11 shrink-0 rounded-full border border-white/15 bg-zinc-900 text-xl">×</button>
      </div>
      {photo && <img src={catalogPhotoUrl(photo)} alt={title} className="min-h-0 flex-1 object-contain" />}
    </div>
  </dialog>;
}
