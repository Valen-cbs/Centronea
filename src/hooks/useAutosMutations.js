import { useCallback, useState } from 'react';
import { saveCar, deleteCar, restoreCar, emptyTrashCars, markCarSold, unmarkCarSold, permanentlyDeleteCar } from '../services/carService.js';

export function useAutosMutations(onSuccess) {
  const [saving, setSaving] = useState(false);
  const [mutationError, setMutationError] = useState('');
  const mutate = useCallback(async (operation, input = undefined) => {
    setSaving(true);
    setMutationError('');
    try {
      const result = await operation(input);
      if (result.cleanupPending) setMutationError('El cambio se guardó, pero quedaron fotos pendientes de limpieza.');
      try { await onSuccess?.(); } catch { setMutationError('El cambio se guardó. Reintentá actualizar el listado.'); }
      return result;
    } catch (error) {
      setMutationError(error.message || 'No se pudo guardar el cambio.');
      throw error;
    } finally { setSaving(false); }
  }, [onSuccess]);
  const createAuto = useCallback(input => mutate(saveCar, input), [mutate]);
  const updateAuto = useCallback(input => mutate(saveCar, input), [mutate]);
  const deleteAuto = useCallback(input => mutate(deleteCar, input), [mutate]);
  const restoreAuto = useCallback(input => mutate(restoreCar, input), [mutate]);
  const emptyTrash = useCallback(() => mutate(emptyTrashCars), [mutate]);
  const markSold = useCallback(input => mutate(markCarSold, input), [mutate]);
  const unmarkSold = useCallback(input => mutate(unmarkCarSold, input), [mutate]);
  const permanentlyDelete = useCallback(input => mutate(permanentlyDeleteCar, input), [mutate]);
  return { saving, mutationError, createAuto, updateAuto, deleteAuto, restoreAuto, emptyTrash, markSold, unmarkSold, permanentlyDelete };
}
