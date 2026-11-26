import { compareCatalogVersions } from '../../lib/catalogRevision.js';
import type { AutoCatalogItem } from '../../types/domain.js';
import { useState } from 'react';
import { useAdminWork } from '../../hooks/useAdminWork.js';
import { useWorkPhotoPreviews } from '../../hooks/useWorkPhotoPreviews.js';
import { adminWork } from '../../services/adminWork.js';
import { vehicleKey } from '../../services/adminCommands.js';
import { projectAdminPhotoChange } from '../../services/adminPhotoProjection.js';
import type { PhotoHistory } from '../../types/catalog.js';
import CarLightbox from '../CarLightbox.jsx';
import PhotoEditor from './PhotoEditor.jsx';

type GalleryPhoto = { originalUrl: string; url: string; history: PhotoHistory[string]; pending?: { id: string; file?: File } };

export default function AdminVehicleGallery({ auto, onClose }: {
  auto: AutoCatalogItem; onClose: () => void;
}) {
  const [index, setIndex] = useState(0);
  const [editing, setEditing] = useState<GalleryPhoto | null>(null);
  const work = useAdminWork();
  const previews = useWorkPhotoPreviews(work, editing?.pending?.file);
  const receipts = new Map(work.map(entry => [entry.id, entry.receipt]));
  const history = { ...auto.fotos_historial };
  const photos: GalleryPhoto[] = auto.fotos.map(url => ({ originalUrl: url, url, history: history[url] ?? [] }));
  for (const entry of work) {
    const { command, receipt } = entry;
    if ((command.kind !== 'crop' && command.kind !== 'restore-photo') ||
        String(command.photo.id) !== String(auto.id) || entry.status === 'failed') continue;
    const slot = photos[command.photo.index];
    const source = command.source && receipts.get(command.source)?.fotos?.[command.photo.index];
    if (!slot || (slot.originalUrl !== (source || command.photo.originalUrl) && (!command.source || slot.pending?.id !== command.source))) continue;
    if (entry.status === 'confirmed' && receipt?.editRevision && auto.edit_revision &&
        compareCatalogVersions(auto.edit_revision, receipt.editRevision) >= 0) continue;
    const change = projectAdminPhotoChange(command, receipt, slot.url, history, new Date(entry.createdAt).toISOString(), previews);
    if (!change) continue;
    if (change.revisions.length) history[change.url] = change.revisions;
    photos[command.photo.index] = { originalUrl: entry.status === 'confirmed' ? change.url : slot.originalUrl,
      url: change.url, history: change.revisions,
      pending: entry.status === 'pending' ? { id: entry.id, file: command.kind === 'crop' ? command.photo.file : undefined } : undefined };
  }

  if (editing) {
    const source = editing.pending?.id;
    const photo = { id: auto.id, index, originalUrl: editing.originalUrl };
    const args = { keys: [vehicleKey(auto.id)], source, after: source ? [source] : undefined };
    const original = editing.history[0]?.url;
    return <PhotoEditor photo={editing} quiet
      onApply={file => adminWork.enqueue({ ...args, kind: 'crop', photo: { ...photo, file } })}
      onRestoreOriginal={original && original !== editing.url
        ? () => adminWork.enqueue({ ...args, kind: 'restore-photo', photo: { ...photo, url: original } })
        : undefined}
      onClose={() => setEditing(null)} />;
  }

  return <CarLightbox isOpen onClose={onClose} photos={photos.map(photo => photo.url)} currentIndex={index}
    onNavigate={setIndex} onEdit={selected => setEditing(photos[selected] ?? null)} autoTitle={`${auto.marca} ${auto.modelo}`} />;
}
