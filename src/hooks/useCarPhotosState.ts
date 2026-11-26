import { existingPhotoDraftId } from '../types/vehiclePhotos.js';
import { useState, useEffect, useCallback, useRef } from 'react';
import type { PhotoHistory } from '../types/catalog.js';
import type { EditableVehiclePhoto, UploadPhotoFile } from '../types/vehiclePhotos.js';

type ExistingPhotoInput = string | { url?: string } | null | undefined;

export function normalizeExistingPhotos(photos: ExistingPhotoInput[] = [], history: PhotoHistory = {}): EditableVehiclePhoto[] {
  if (!Array.isArray(photos)) return [];
  return photos
    .map((photo) => (typeof photo === 'string' ? photo : photo?.url))
    .filter((url): url is string => Boolean(url))
    .map((url, index) => ({
      id: existingPhotoDraftId(url, index),
      url,
      history: history[url] || [],
      pendingFile: undefined,
    }));
}

/**
 * useCarPhotosState - Gestión del estado de fotos y ciclo de vida de URLs temporales (SOLID: SRP).
 * Aísla la creación y revocación de object URLs de los componentes visuales del formulario.
 * Mantiene objetos File nativos 100% compatibles con FileReader, Canvas y FormData sin envoltorios Proxy.
 */
export function useCarPhotosState(initialPhotos: ExistingPhotoInput[] = [], initialHistory: PhotoHistory = {}) {
  const [existingPhotos, setExistingPhotos] = useState(() => normalizeExistingPhotos(initialPhotos, initialHistory));
  const [removedPhotos, setRemovedPhotos] = useState<EditableVehiclePhoto[]>([]);
  const [newFiles, setNewFiles] = useState<UploadPhotoFile[]>([]);
  const editPreviews = useRef(new Set<string>());

  const newFilesRef = useRef(newFiles);
  newFilesRef.current = newFiles;

  useEffect(() => {
    const previews = editPreviews.current;
    return () => {
      newFilesRef.current.forEach((file) => {
        if (file?.preview) URL.revokeObjectURL(file.preview);
      });
      previews.forEach(url => URL.revokeObjectURL(url));
    };
  }, []);

  const resetPhotos = useCallback((nextRawPhotos: ExistingPhotoInput[] = [], history: PhotoHistory = {}) => {
    newFilesRef.current.forEach((file) => {
      if (file?.preview) URL.revokeObjectURL(file.preview);
    });
    editPreviews.current.forEach(url => URL.revokeObjectURL(url));
    editPreviews.current.clear();
    setExistingPhotos(normalizeExistingPhotos(nextRawPhotos, history));
    setRemovedPhotos([]);
    setNewFiles([]);
  }, []);

  const restoreSubmittedPhotos = useCallback((photos: EditableVehiclePhoto[], files: UploadPhotoFile[], removed: EditableVehiclePhoto[]) => {
    const makePreview = (file: File) => {
      const url = URL.createObjectURL(file);
      editPreviews.current.add(url);
      return url;
    };
    for (const file of files) {
      file.preview = makePreview(file);
      if (file.history?.length) file.history = file.history.map(item => ({ ...item, url: makePreview(item.file) }));
    }
    setNewFiles(files);
    setRemovedPhotos(removed);
    setExistingPhotos(photos.map(photo => ({
      ...photo,
      url: photo.pendingFile ? makePreview(photo.pendingFile) : photo.url,
      history: photo.history.map(item => item.file ? { ...item, url: makePreview(item.file) } : item),
    })));
  }, []);

  const handleFilesSelected = useCallback((files?: ArrayLike<UploadPhotoFile> | null) => {
    if (!files || !files.length) return;
    const timestamp = Date.now();
    const preparedFiles = Array.from(files).map((file, index) => {
      const fileId = file.id || `new-file-${timestamp}-${index}-${Math.random().toString(36).slice(2, 7)}`;
      let preview = '';
      try {
        preview = file.preview || (file instanceof Blob ? URL.createObjectURL(file) : '');
      } catch {
        preview = '';
      }
      if (preview) editPreviews.current.add(preview);

      // Asignar propiedades directamente sobre el objeto File nativo sin envolver en Proxy
      try {
        file.id = fileId;
        file.preview = preview;
      } catch {
        try {
          Object.assign(file, { id: fileId, preview });
        } catch {
          // Fallback seguro
        }
      }
      return file;
    });

    setNewFiles((previous) => [...previous, ...preparedFiles]);
  }, []);

  const handleRemoveNewFile = useCallback((fileOrPreview: string | UploadPhotoFile) => {
    const preview = typeof fileOrPreview === 'string' ? fileOrPreview : fileOrPreview?.preview;
    const fileId = typeof fileOrPreview === 'object' ? fileOrPreview?.id : null;
    setNewFiles((previous) => {
      const targetFile = previous.find(
        (file) => file === fileOrPreview || (fileId && file.id === fileId) || (preview && file.preview === preview)
      );
      if (!targetFile) return previous;
      if (targetFile?.preview) {
        URL.revokeObjectURL(targetFile.preview);
      }
      return previous.filter((file) => file !== targetFile);
    });
  }, []);

  const handleRemoveExistingPhoto = useCallback((photoToRemove: EditableVehiclePhoto) => {
    setExistingPhotos((previous) => previous.filter((photo) => photo.id !== photoToRemove.id));
    if (photoToRemove?.databaseId || photoToRemove?.url) {
      setRemovedPhotos((previous) => [...previous, photoToRemove]);
    }
  }, []);

  const handleReorderExistingPhotos = useCallback((reorderedPhotos: EditableVehiclePhoto[]) => {
    setExistingPhotos(reorderedPhotos);
  }, []);

  const handleReorderNewFiles = useCallback((reorderedFiles: UploadPhotoFile[]) => {
    setNewFiles(reorderedFiles);
  }, []);

  // La identidad y la posición se conservan aunque cambie el archivo visible.
  const handleEditPhoto = useCallback((id: string, file: UploadPhotoFile, isNew = false) => {
    const preview = URL.createObjectURL(file);
    file.preview = preview;
    editPreviews.current.add(preview);
    const savedAt = new Date().toISOString();
    if (isNew) {
      setNewFiles(previous => previous.map(photo => {
        if (photo.id !== id) return photo;
        file.id = photo.id;
        file.history = [...(photo.history || []), { file: photo, url: photo.preview, savedAt }];
        return file;
      }));
    } else {
      setExistingPhotos(previous => previous.map(photo => photo.id !== id ? photo : {
        ...photo, url: preview, pendingFile: file,
        history: [...photo.history, { url: photo.url, file: photo.pendingFile, savedAt }],
      }));
    }
  }, []);

  const handleRestorePhoto = useCallback((id: string, isNew = false, target?: 'original') => {
    const original = target === 'original';
    if (isNew) {
      setNewFiles(previous => previous.map(photo => {
        const revision = photo.history?.at(original ? 0 : -1);
        if (photo.id !== id || !photo.history || !revision) return photo;
        // No mutar una versión que aún puede estar en uso por el editor.
        const restored = new File([revision.file], revision.file.name, { type: revision.file.type });
        Object.assign(restored, { id: photo.id, preview: revision.url, history: photo.history.slice(0, original ? 0 : -1) });
        return restored;
      }));
    } else {
      setExistingPhotos(previous => previous.map(photo => {
        const revision = photo.history.at(original ? 0 : -1);
        if (photo.id !== id || !revision) return photo;
        return { ...photo, url: revision.url, pendingFile: revision.file, history: photo.history.slice(0, original ? 0 : -1) };
      }));
    }
  }, []);

  const totalPhotosCount = existingPhotos.length + newFiles.length;

  return {
    existingPhotos,
    removedPhotos,
    newFiles,
    totalPhotosCount,
    handleFilesSelected,
    handleRemoveNewFile,
    handleRemoveExistingPhoto,
    handleReorderExistingPhotos,
    handleReorderNewFiles,
    resetPhotos,
    restoreSubmittedPhotos,
    handleEditPhoto,
    handleRestorePhoto,
  };
}
