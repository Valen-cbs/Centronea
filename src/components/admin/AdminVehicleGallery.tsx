import type { AutoCatalogItem } from '../../types/domain.js';
import { useLayoutEffect, useState } from 'react';
import { saveCarPhoto } from '../../services/carService.js';
import { useToast } from '../../contexts/ToastContext.jsx';
import { useAdminVehicleWork } from '../../hooks/useAdminVehicleWork.js';
import { adminVehicleWork, vehicleWorkKey, VehicleSessionChanged } from '../../services/adminVehicleWork.js';
import CarLightbox from '../CarLightbox.jsx';
import PhotoEditor from './PhotoEditor.jsx';

export default function AdminVehicleGallery({ auto, onClose, onPhotosSaved }: {
  auto: AutoCatalogItem; onClose: () => void; onPhotosSaved?: (id: AutoCatalogItem['id'], photos: string[]) => void;
}) {
  const [index, setIndex] = useState(0);
  const [editing, setEditing] = useState(false);
  const [savedPhotos, setSavedPhotos] = useState<{ revision?: string; photos: string[] } | null>(null);
  const [preview, setPreview] = useState<{ file: File; url: string } | null>(null);
  const work = useAdminVehicleWork(auto.id);
  const pendingCrop = work?.status === 'pending' && work.work.kind === 'crop' ? work.work.photo : null;
  const error = work?.status === 'failed' && work.work.kind === 'crop' ? work.error : '';
  const pendingFile = pendingCrop?.file;
  const { showToast } = useToast();
  useLayoutEffect(() => {
    if (!(pendingFile instanceof Blob)) return;
    const url = URL.createObjectURL(pendingFile);
    setPreview({ file: pendingFile, url });
    return () => URL.revokeObjectURL(url);
  }, [pendingFile]);

  const photos = savedPhotos && savedPhotos.revision === auto.revision ? savedPhotos.photos : auto.fotos || [];
  const visiblePhotos = pendingCrop && preview?.file === pendingCrop.file
    ? photos.map((url, i) => i === pendingCrop.index && url === pendingCrop.originalUrl ? preview.url : url)
    : photos;
  const apply = (file: File) => {
    const key = vehicleWorkKey(auto.id);
    if (adminVehicleWork.get(key)?.status === 'pending') throw new Error('Ya hay un cambio en curso para este vehículo.');
    const photo = { id: auto.id, index, originalUrl: photos[index], file };
    void adminVehicleWork.run(key, { kind: 'crop', photo }, ({ assertSession }) => saveCarPhoto(photo, assertSession))
      .then(updated => {
        setSavedPhotos({ revision: auto.revision, photos: updated });
        onPhotosSaved?.(auto.id, updated);
        showToast('Recorte guardado correctamente', 'success');
      })
      .catch(err => {
        if (!(err instanceof VehicleSessionChanged)) {
          showToast((err instanceof Error && err.message) || 'No se pudo guardar el recorte.', 'error', 0);
        }
      });
  };
  return editing ? <PhotoEditor photo={{ url: photos[index], history: [] }}
    onApply={apply} onRestore={() => {}} onClose={() => setEditing(false)} />
    : <CarLightbox isOpen onClose={onClose} photos={visiblePhotos} currentIndex={index} onNavigate={setIndex}
      onEdit={work?.status === 'pending' ? null : () => setEditing(true)} autoTitle={`${auto.marca} ${auto.modelo}`}
      feedback={pendingCrop ? <p role="status">Guardando recorte… Podés cerrar la galería.</p>
        : error ? <p role="alert" className="text-rose-300">{error}</p> : null} />;
}
