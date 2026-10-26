import { lazy, Suspense, useState } from 'react';
import { Camera } from 'lucide-react';

const CarLightbox = lazy(() => import('../CarLightbox.jsx'));

export default function AdminVehicleThumbnail({ auto }) {
  const [open, setOpen] = useState(false);
  const [index, setIndex] = useState(0);
  const count = auto.fotos?.length ?? 0;
  const label = `${count} foto${count === 1 ? '' : 's'}`;

  return <><button type="button" disabled={!count} aria-label={`Ver fotos de ${auto.marca} ${auto.modelo}`} onClick={() => { setIndex(0); setOpen(true); }} className="admin-vehicle-thumbnail h-12 w-16 shrink-0 rounded-xl bg-slate-100 dark:bg-dm-800">
    {auto.fotos?.[0]
      ? <img src={auto.fotos[0]} alt={`${auto.marca} ${auto.modelo}`} className="h-full w-full object-cover" loading="lazy" />
      : <div className="flex h-full items-center justify-center text-[10px] text-slate-400">Sin foto</div>}
    {count > 0 && <span className="admin-vehicle-photo-count" aria-label={label} title={label}><Camera aria-hidden="true" /><span>{count}</span></span>}
  </button>{open && <Suspense fallback={<span role="status">Abriendo fotos…</span>}><CarLightbox isOpen onClose={() => setOpen(false)} photos={auto.fotos} currentIndex={index} onNavigate={setIndex} autoTitle={`${auto.marca} ${auto.modelo}`} /></Suspense>}</>;
}
