import { useCallback, useState } from 'react';
import { saveCar, deleteCar, restoreCar, emptyTrashCars, markCarSold, unmarkCarSold, permanentlyDeleteCar } from '../services/carService.js';
import type { SaveCarInput } from '../services/carService.js';
import type { VehicleSaveReceipt } from '../../shared/vehicleCommands.js';

export function useAutosMutations(onSuccess?: () => void | Promise<void>) {
  const [saving, setSaving] = useState(false);
  const [mutationError, setMutationError] = useState('');
  const mutate = useCallback(async <Input, Receipt extends VehicleSaveReceipt>(
    operation: (input: Input) => Promise<Receipt>, input: Input,
  ) => {
    setSaving(true);
    setMutationError('');
    try {
      const result = await operation(input);
      if (result.cleanupPending) setMutationError('El cambio se guardó, pero quedaron fotos pendientes de limpieza.');
      try { await onSuccess?.(); } catch { setMutationError('El cambio se guardó. Reintentá actualizar el listado.'); }
      return result;
    } catch (error) {
      const message = typeof error === 'object' && error !== null && 'message' in error && typeof error.message === 'string'
        ? error.message : '';
      setMutationError(message || 'No se pudo guardar el cambio.');
      throw error;
    } finally { setSaving(false); }
  }, [onSuccess]);
  const createAuto = useCallback((input: SaveCarInput) => mutate(saveCar, input), [mutate]);
  const updateAuto = useCallback((input: SaveCarInput) => mutate(saveCar, input), [mutate]);
  const deleteAuto = useCallback((input: Parameters<typeof deleteCar>[0]) => mutate(deleteCar, input), [mutate]);
  const restoreAuto = useCallback((input: Parameters<typeof restoreCar>[0]) => mutate(restoreCar, input), [mutate]);
  const emptyTrash = useCallback(() => mutate(emptyTrashCars, undefined), [mutate]);
  const markSold = useCallback((input: Parameters<typeof markCarSold>[0]) => mutate(markCarSold, input), [mutate]);
  const unmarkSold = useCallback((input: Parameters<typeof unmarkCarSold>[0]) => mutate(unmarkCarSold, input), [mutate]);
  const permanentlyDelete = useCallback((input: Parameters<typeof permanentlyDeleteCar>[0]) => mutate(permanentlyDeleteCar, input), [mutate]);
  return { saving, mutationError, createAuto, updateAuto, deleteAuto, restoreAuto, emptyTrash, markSold, unmarkSold, permanentlyDelete };
}
