import { photoDisplayUrl } from '../../lib/photoDisplayUrl.js';
import type { AutoCatalogItem } from '../../types/domain.js';
import { useState } from 'react';
import { warmCarLightbox } from '../../lib/loadCarLightbox.js';
import AdminVehicleGallery from './AdminVehicleGallery.jsx';
import { getThumbnailUrl } from '../../../shared/photoVariants.js';

export default function AdminVehicleThumbnail({ auto, onOpenPhotos = null }: { auto: AutoCatalogItem; onOpenPhotos?: ((auto: AutoCatalogItem) => void) | null }) {
  const [open, setOpen] = useState(false);
  const photos = auto.fotos || [];
  const count = photos.length;
  const prepare = () => warmCarLightbox(photos);

  return <><button type="button" disabled={!count} aria-label={`Ver fotos de ${auto.marca} ${auto.modelo}`} onPointerEnter={prepare} onPointerDown={prepare} onFocus={prepare} onClick={() => onOpenPhotos ? onOpenPhotos(auto) : setOpen(true)} className="admin-vehicle-thumbnail h-12 w-16 shrink-0 rounded-xl bg-slate-100 dark:bg-dm-800">
    {photos[0]
      ? <img src={photoDisplayUrl(getThumbnailUrl(photos[0]) ?? photos[0])} alt={`${auto.marca} ${auto.modelo}`} className="h-full w-full object-cover" loading="lazy" decoding="async" />
      : <div className="flex h-full items-center justify-center text-[10px] text-slate-400">Sin foto</div>}
  </button>{open && <AdminVehicleGallery auto={auto} onClose={() => setOpen(false)} />}</>;
}
