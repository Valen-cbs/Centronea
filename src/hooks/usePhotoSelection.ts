import { useCallback, useState } from 'react';
import type { EditableVehiclePhoto, UploadPhotoFile } from '../types/vehiclePhotos.js';

export type GalleryPhoto = { id: string; url: string } & (
  { isNew: true; photo: UploadPhotoFile } | { isNew: false; photo: EditableVehiclePhoto }
);

interface PhotoSelectionOptions {
  gallery: GalleryPhoto[];
  disabled: boolean;
  onRemoveNewFile: (file: UploadPhotoFile | string) => void;
  onRemoveExistingPhoto: (photo: EditableVehiclePhoto) => void;
  onReset: () => void;
}

const photoKey = (id: string, isNew: boolean) => `${isNew ? 'new' : 'existing'}:${id}`;

export function usePhotoSelection({ gallery, disabled, onRemoveNewFile, onRemoveExistingPhoto, onReset }: PhotoSelectionOptions) {
  const [selectionMode, setSelectionMode] = useState(false);
  const [marked, setMarked] = useState(() => new Set<string>());
  const [pendingRemoval, setPendingRemoval] = useState<GalleryPhoto[] | null>(null);
  const isMarked = (id: string, isNew: boolean) => marked.has(photoKey(id, isNew));
  const markedPhotos = gallery.filter(item => isMarked(item.id, item.isNew));

  const resetSelection = useCallback(() => {
    setSelectionMode(false);
    setMarked(new Set());
    onReset();
  }, [onReset]);

  function toggleSelection(id: string, isNew: boolean) {
    if (disabled) return;
    setSelectionMode(true);
    setMarked(previous => {
      const next = new Set(previous);
      const key = photoKey(id, isNew);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  function toggleAll() {
    if (disabled) return;
    setMarked(markedPhotos.length === gallery.length ? new Set() : new Set(gallery.map(item => photoKey(item.id, item.isNew))));
  }

  function requestRemoval(id: string, isNew: boolean) {
    if (disabled) return;
    const target = gallery.find(item => item.id === id && item.isNew === isNew);
    if (target) setPendingRemoval([target]);
  }

  function requestMarkedRemoval() {
    if (!disabled && markedPhotos.length) setPendingRemoval(markedPhotos);
  }

  function confirmRemoval() {
    if (disabled || !pendingRemoval) return;
    const keys = new Set(pendingRemoval.map(item => photoKey(item.id, item.isNew)));
    for (const item of gallery.filter(photo => keys.has(photoKey(photo.id, photo.isNew)))) {
      if (item.isNew) onRemoveNewFile(item.photo.preview || item.photo);
      else onRemoveExistingPhoto(item.photo);
    }
    setPendingRemoval(null);
    resetSelection();
  }

  return {
    selectionMode, markedPhotos, pendingRemoval, isMarked, resetSelection, toggleSelection, toggleAll,
    startSelection: () => { if (!disabled) setSelectionMode(true); },
    requestRemoval, requestMarkedRemoval, confirmRemoval, dismissRemoval: () => setPendingRemoval(null),
  };
}
