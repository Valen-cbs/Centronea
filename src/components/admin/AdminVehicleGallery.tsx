import type { AutoCatalogItem } from '../../types/domain.js';
import { useState } from 'react';
import { saveCarPhoto } from '../../services/carService.js';
import CarLightbox from '../CarLightbox.jsx';
import PhotoEditor from './PhotoEditor.jsx';

/** La galería permanece abierta aunque la actualización reordene la tabla. */
export default function AdminVehicleGallery({ auto, onClose }: { auto: AutoCatalogItem; onClose: () => void }) {
  const [index, setIndex] = useState(0);
  const [editing, setEditing] = useState(false);
  const [savedPhotos, setSavedPhotos] = useState<{ revision?: string; photos: string[] } | null>(null);
  const photos = savedPhotos && savedPhotos.revision === auto.revision ? savedPhotos.photos : auto.fotos || [];
  return editing ? <PhotoEditor photo={{ url: photos[index], history: [] }}
    onApply={async (file: File) => {
      const updated = await saveCarPhoto({ id: auto.id, index, originalUrl: photos[index], file });
      setSavedPhotos({ revision: auto.revision, photos: updated });
    }} onRestore={() => {}} onClose={() => setEditing(false)} />
    : <CarLightbox isOpen onClose={onClose} photos={photos} currentIndex={index} onNavigate={setIndex}
      onEdit={() => setEditing(true)} autoTitle={`${auto.marca} ${auto.modelo}`} />;
}
