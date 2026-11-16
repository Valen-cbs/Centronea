import { lazy, startTransition, Suspense, useState } from 'react';
import { saveCarPhoto } from '../../services/carService.js';

const CarLightbox = lazy(() => import('../CarLightbox.jsx'));
const PhotoEditor = lazy(() => import('./PhotoEditor.jsx'));

export default function AdminVehicleThumbnail({ auto }) {
  const [open, setOpen] = useState(false);
  const [index, setIndex] = useState(0);
  const [editing, setEditing] = useState(false);
  const [savedPhotos, setSavedPhotos] = useState(null);
  const photos = savedPhotos || auto.fotos || [];
  const count = auto.fotos?.length ?? 0;

  return <><button type="button" disabled={!count} aria-label={`Ver fotos de ${auto.marca} ${auto.modelo}`} onClick={() => { setIndex(0); setOpen(true); }} className="admin-vehicle-thumbnail h-12 w-16 shrink-0 rounded-xl bg-slate-100 dark:bg-dm-800">
    {auto.fotos?.[0]
      ? <img src={auto.fotos[0]} alt={`${auto.marca} ${auto.modelo}`} className="h-full w-full object-cover" loading="lazy" />
      : <div className="flex h-full items-center justify-center text-[10px] text-slate-400">Sin foto</div>}
  </button>{open && <Suspense fallback={<span role="status">Abriendo fotos…</span>}>
    {editing ? <PhotoEditor photo={{ url: photos[index], history: [] }}
      onApply={async file => {
        const updated = await saveCarPhoto({ id: auto.id, index, originalUrl: photos[index], file });
        setSavedPhotos(updated);
      }} onRestore={() => {}} onClose={() => setEditing(false)} />
      : <CarLightbox isOpen onClose={() => setOpen(false)} photos={photos} currentIndex={index} onNavigate={setIndex}
        onEdit={() => startTransition(() => setEditing(true))} autoTitle={`${auto.marca} ${auto.modelo}`} />}
  </Suspense>}</>;
}
