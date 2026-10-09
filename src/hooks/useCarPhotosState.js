import { useState, useEffect, useCallback, useRef } from 'react';
import { clearDraftFiles, loadDraftFiles, saveDraftFiles } from '../lib/photoDraftStorage.js';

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
 * Integra persistencia local con IndexedDB para evitar pérdidas por recarga involuntaria en móviles.
 */
export function useCarPhotosState(initialPhotos = [], autoId = null) {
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
    clearDraftFiles(autoId);
  }, [autoId]);

  const handleFilesSelected = useCallback((files) => {
    const timestamp = Date.now();
    const preparedFiles = files.map((file, index) => {
      let preview = '';
      try {
        preview = file.preview || (file instanceof Blob ? URL.createObjectURL(file) : '');
      } catch {
        preview = '';
      }

      const fileId = file.id || `new-file-${timestamp}-${index}-${Math.random().toString(36).slice(2, 7)}`;

      try {
        file.id = fileId;
        file.preview = preview;
      } catch {
        // Fallback seguro en navegadores donde el objeto File es sellado o no extensible
      }

      // Si las propiedades no pudieron escribirse en file, creamos un proxy transparente
      if (file.id !== fileId || file.preview !== preview) {
        return new Proxy(file, {
          get(target, prop) {
            if (prop === 'id') return fileId;
            if (prop === 'preview') return preview;
            const val = target[prop];
            return typeof val === 'function' ? val.bind(target) : val;
          },
        });
      }

      return file;
    });

    setNewFiles((previous) => {
      const next = [...previous, ...preparedFiles];
      saveDraftFiles(autoId, next);
      return next;
    });
  }, [autoId]);

  // Cargar fotos de borrador previamente guardadas en IndexedDB estrictamente una sola vez al montar
  const hasLoadedDraftRef = useRef(false);

  useEffect(() => {
    if (hasLoadedDraftRef.current) return;
    hasLoadedDraftRef.current = true;

    let isMounted = true;
    loadDraftFiles(autoId).then((draftFiles) => {
      if (isMounted && Array.isArray(draftFiles) && draftFiles.length > 0) {
        setNewFiles((previous) => {
          if (previous.length > 0) return previous;
          const timestamp = Date.now();
          const restoredFiles = draftFiles.map((file, index) => {
            let preview = '';
            try {
              preview = file.preview || (file instanceof Blob ? URL.createObjectURL(file) : '');
            } catch {
              preview = '';
            }
            const fileId = file.id || `draft-file-${timestamp}-${index}-${Math.random().toString(36).slice(2, 7)}`;
            try {
              file.id = fileId;
              file.preview = preview;
            } catch {}
            if (file.id !== fileId || file.preview !== preview) {
              return new Proxy(file, {
                get(target, prop) {
                  if (prop === 'id') return fileId;
                  if (prop === 'preview') return preview;
                  const val = target[prop];
                  return typeof val === 'function' ? val.bind(target) : val;
                },
              });
            }
            return file;
          });
          return restoredFiles;
        });
      }
    });

    return () => {
      isMounted = false;
    };
  }, [autoId]);

  const handleRemoveNewFile = useCallback((fileOrPreview) => {
    const preview = typeof fileOrPreview === 'string' ? fileOrPreview : fileOrPreview?.preview;
    const fileId = typeof fileOrPreview === 'object' ? fileOrPreview?.id : null;
    setNewFiles((previous) => {
      const targetFile = previous.find(
        (file) => (fileId && file.id === fileId) || (preview && file.preview === preview)
      );
      if (targetFile?.preview) {
        URL.revokeObjectURL(targetFile.preview);
      }
      const next = previous.filter((file) => file !== targetFile && file.preview !== preview);
      saveDraftFiles(autoId, next);
      return next;
    });
  }, [autoId]);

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
    saveDraftFiles(autoId, reorderedFiles);
  }, [autoId]);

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
