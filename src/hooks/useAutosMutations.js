import { useCallback, useState } from 'react';
import { api } from '../lib/apiClient.js';
import { normalizeCarPayload } from '../lib/carNormalizer.js';
import { removeCarImages, uploadCarImages } from '../lib/storage.js';

export { normalizeCarPayload, normalizeCarPayload as normalizePayload };

/**
 * Hook para mutaciones de vehículos (creación, edición y eliminación).
 * Principio SRP / GRASP: Controlador especializado exclusivamente en operaciones de escritura
 * y orquestación con el almacenamiento de imágenes (Cloudflare R2).
 */
export function useAutosMutations(onSuccess) {
  const [saving, setSaving] = useState(false);
  const [mutationError, setMutationError] = useState('');

  const createAuto = useCallback(
    async ({ values, newFiles }) => {
      setSaving(true);
      setMutationError('');

      let uploadedUrls = [];

      try {
        uploadedUrls = await uploadCarImages(newFiles);
        const payload = normalizeCarPayload(values, [], uploadedUrls);

        const result = await api.post('/api/autos', payload);
        if (onSuccess) {
          await onSuccess();
        }
        return result;
      } catch (operationError) {
        if (uploadedUrls.length) {
          await removeCarImages(uploadedUrls).catch(() => undefined);
        }

        setMutationError(operationError.message || 'No se pudo crear el vehículo.');
        throw operationError;
      } finally {
        setSaving(false);
      }
    },
    [onSuccess],
  );

  const updateAuto = useCallback(
    async ({ id, values, existingPhotos, removedPhotos, newFiles }) => {
      setSaving(true);
      setMutationError('');

      let uploadedUrls = [];

      try {
        uploadedUrls = await uploadCarImages(newFiles, id);
        const payload = normalizeCarPayload(values, existingPhotos, uploadedUrls);

        const result = await api.put(`/api/autos/${id}`, payload);

        if (removedPhotos?.length) {
          // Extraemos URLs limpias si vienen como objetos { id, url }
          const removedUrls = removedPhotos.map((p) => (typeof p === 'string' ? p : p?.url)).filter(Boolean);
          await removeCarImages(removedUrls).catch(() => undefined);
        }

        if (onSuccess) {
          await onSuccess();
        }
        return result;
      } catch (operationError) {
        if (uploadedUrls.length) {
          await removeCarImages(uploadedUrls).catch(() => undefined);
        }

        setMutationError(operationError.message || 'No se pudo actualizar el vehículo.');
        throw operationError;
      } finally {
        setSaving(false);
      }
    },
    [onSuccess],
  );

  const deleteAuto = useCallback(
    async (auto) => {
      setSaving(true);
      setMutationError('');

      try {
        const result = await api.delete(`/api/autos/${auto.id}`);

        if (auto.fotos?.length) {
          await removeCarImages(auto.fotos).catch(() => undefined);
        }

        if (onSuccess) {
          await onSuccess();
        }
        return result;
      } catch (operationError) {
        setMutationError(operationError.message || 'No se pudo eliminar el vehículo.');
        throw operationError;
      } finally {
        setSaving(false);
      }
    },
    [onSuccess],
  );

  return {
    saving,
    mutationError,
    createAuto,
    updateAuto,
    deleteAuto,
  };
}
