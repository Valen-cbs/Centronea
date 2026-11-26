import { compareCatalogVersions } from '../../lib/catalogRevision.js';
import type { AutoCatalogItem } from '../../types/domain.js';
import { useState } from 'react';
import { useAdminWork } from '../../hooks/useAdminWork.js';
import { useWorkPhotoPreviews } from '../../hooks/useWorkPhotoPreviews.js';
import { adminWork } from '../../services/adminWork.js';
import { vehicleKey } from '../../services/adminCommands.js';
import CarLightbox from '../CarLightbox.jsx';
import PhotoEditor from './PhotoEditor.jsx';

type GalleryPhoto = { originalUrl: string; url: string; pending?: { id: string; file: File } };

export default function AdminVehicleGallery({ auto, onClose }: {
  auto: AutoCatalogItem; onClose: () => void;
}) {
  const [index, setIndex] = useState(0);
  const [editing, setEditing] = useState<GalleryPhoto | null>(null);
  const work = useAdminWork();
  const previews = useWorkPhotoPreviews(work, editing?.pending?.file);
  const receipts = new Map(work.map(entry => [entry.id, entry.receipt]));
  const photos: GalleryPhoto[] = auto.fotos.map(url => ({ originalUrl: url, url }));
  for (const entry of work) {
    const { command, receipt } = entry;
    if (command.kind !== 'crop' || command.photo.id !== auto.id || entry.status === 'failed') continue;
    const slot = photos[command.photo.index];
    const source = command.source && receipts.get(command.source)?.fotos?.[command.photo.index];
    if (!slot || (slot.originalUrl !== (source || command.photo.originalUrl) && (!command.source || slot.pending?.id !== command.source))) continue;
    if (entry.status === 'confirmed') {
      if (receipt?.editRevision && auto.edit_revision &&
          compareCatalogVersions(auto.edit_revision, receipt.editRevision) >= 0) continue;
      const url = receipt?.fotos?.[command.photo.index];
      if (url) photos[command.photo.index] = { originalUrl: url, url };
    } else {
      const { file } = command.photo;
      if (!file) continue;
      photos[command.photo.index] = { ...slot, url: previews.get(file) ?? slot.url, pending: { id: entry.id, file } };
    }
  }

  if (editing) return <PhotoEditor photo={{ url: editing.url, history: [] }} quiet
    onApply={file => adminWork.enqueue({
      kind: 'crop', keys: [vehicleKey(auto.id)], source: editing.pending?.id,
      after: editing.pending ? [editing.pending.id] : undefined,
      photo: { id: auto.id, index, originalUrl: editing.originalUrl, file },
    })} onRestore={() => {}} onClose={() => setEditing(null)} />;

  return <CarLightbox isOpen onClose={onClose} photos={photos.map(photo => photo.url)} currentIndex={index}
    onNavigate={setIndex} onEdit={() => setEditing(photos[index] ?? null)} autoTitle={`${auto.marca} ${auto.modelo}`} />;
}
