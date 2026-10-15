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
 * Mantiene objetos File nativos 100% compatibles con FileReader, Canvas y FormData sin envoltorios Proxy.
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

  const handleRemoveNewFile = useCallback((fileOrPreview) => {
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

  const handleRemoveExistingPhoto = useCallback((photoToRemove) => {
    setExistingPhotos((previous) => previous.filter((photo) => photo.id !== photoToRemove.id));
    if (photoToRemove?.databaseId || photoToRemove?.url) {
      setRemovedPhotos((previous) => [...previous, photoToRemove]);
    }
  }, []);

  const handleReorderExistingPhotos = useCallback((reorderedPhotos) => {
    setExistingPhotos(reorderedPhotos);
  }, []);

  const handleReorderNewFiles = useCallback((reorderedFiles) => {
    setNewFiles(reorderedFiles);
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
  };
}
