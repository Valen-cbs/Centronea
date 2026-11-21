import { useCallback, useRef, useState } from 'react';
import { saveCar, deleteCar, restoreCar, emptyTrashCars, markCarSold, unmarkCarSold, permanentlyDeleteCar } from '../services/carService.js';
import type { SaveCarInput } from '../services/carService.js';
import type { VehicleSaveReceipt } from '../../shared/vehicleCommands.js';

type InventoryAction = 'delete' | 'restore' | 'empty-trash' | 'sell' | 'unsell' | 'permanent-delete';

export function useAutosMutations(onSuccess?: () => void | Promise<void>) {
  const activeAction = useRef<InventoryAction | null>(null);
  const [pendingAction, setPendingAction] = useState<InventoryAction | null>(null);
  const [mutationError, setMutationError] = useState('');
  const mutate = useCallback(async <Input, Receipt extends VehicleSaveReceipt>(
    action: InventoryAction, operation: (input: Input) => Promise<Receipt>, input: Input,
  ) => {
    if (activeAction.current) throw new Error('Ya hay un cambio de inventario en curso.');
    activeAction.current = action;
    setPendingAction(action);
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
    } finally {
      activeAction.current = null;
      setPendingAction(null);
    }
  }, [onSuccess]);
  // El guardado de fichas se serializa por vehículo en adminVehicleWork.
  const saveAuto = useCallback((input: SaveCarInput) => saveCar(input), []);
  const deleteAuto = useCallback((input: Parameters<typeof deleteCar>[0]) => mutate('delete', deleteCar, input), [mutate]);
  const restoreAuto = useCallback((input: Parameters<typeof restoreCar>[0]) => mutate('restore', restoreCar, input), [mutate]);
  const emptyTrash = useCallback(() => mutate('empty-trash', emptyTrashCars, undefined), [mutate]);
  const markSold = useCallback((input: Parameters<typeof markCarSold>[0]) => mutate('sell', markCarSold, input), [mutate]);
  const unmarkSold = useCallback((input: Parameters<typeof unmarkCarSold>[0]) => mutate('unsell', unmarkCarSold, input), [mutate]);
  const permanentlyDelete = useCallback((input: Parameters<typeof permanentlyDeleteCar>[0]) => mutate('permanent-delete', permanentlyDeleteCar, input), [mutate]);
  return { saving: pendingAction !== null, pendingAction, mutationError, createAuto: saveAuto, updateAuto: saveAuto, deleteAuto, restoreAuto, emptyTrash, markSold, unmarkSold, permanentlyDelete };
}
