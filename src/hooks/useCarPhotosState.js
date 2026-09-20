import { useState, useEffect, useCallback, useRef } from 'react';

export function normalizeExistingPhotos(photos = []) {
  if (!Array.isArray(photos)) return [];
  return photos
    .map((photo) => (typeof photo === 'string' ? photo : photo?.url))
    .filter(Boolean)
    .map((url, index) => ({
      id: `photo-${index}-${url.slice(-12)}`,
      url,
    }));
}

/**
 * useCarPhotosState - Gestión del estado de fotos y ciclo de vida de URLs temporales (SOLID: SRP).
 * Aísla la creación y revocación de object URLs de los componentes visuales del formulario.
 */
export function useCarPhotosState(initialPhotos = []) {
  const [existingPhotos, setExistingPhotos] = useState(() => normalizeExistingPhotos(initialPhotos));
  const [removedPhotos, setRemovedPhotos] = useState([]);
  const [newFiles, setNewFiles] = useState([]);

  const newFilesRef = useRef(newFiles);
  newFilesRef.current = newFiles;

  useEffect(() => {
    return () => {
      newFilesRef.current.forEach((file) => {
        if (file?.preview) URL.revokeObjectURL(file.preview);
      });
    };
  }, []);

  const resetPhotos = useCallback((nextRawPhotos = []) => {
    newFilesRef.current.forEach((file) => {
      if (file?.preview) URL.revokeObjectURL(file.preview);
    });
    setExistingPhotos(normalizeExistingPhotos(nextRawPhotos));
    setRemovedPhotos([]);
    setNewFiles([]);
  }, []);

  const handleFilesSelected = useCallback((files) => {
    const preparedFiles = files.map((file) =>
      Object.assign(file, {
        preview: URL.createObjectURL(file),
      })
    );
    setNewFiles((previous) => [...previous, ...preparedFiles]);
  }, []);

  const handleRemoveNewFile = useCallback((preview) => {
    setNewFiles((previous) => {
      const targetFile = previous.find((file) => file.preview === preview);
      if (targetFile?.preview) {
        URL.revokeObjectURL(targetFile.preview);
      }
      return previous.filter((file) => file.preview !== preview);
    });
  }, []);

  const handleRemoveExistingPhoto = useCallback((photoToRemove) => {
    setExistingPhotos((previous) => previous.filter((photo) => photo.id !== photoToRemove.id));
    if (photoToRemove?.databaseId || photoToRemove?.url) {
      setRemovedPhotos((previous) => [...previous, photoToRemove]);
    }
  }, []);

  const handleReorderExistingPhotos = useCallback((reorderedPhotos) => {
    setExistingPhotos(reorderedPhotos);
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
    resetPhotos,
  };
}
