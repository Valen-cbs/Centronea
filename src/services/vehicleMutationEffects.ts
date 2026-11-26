import type { ZodType } from 'zod';
import { invalidateCatalogCaches } from './catalogInvalidation.js';
import { clearEditableImageCache } from './editableImageCache.js';
import { notifyAdminInventoryChange } from './adminInventoryEvents.js';

export function applyVehicleMutationEffects(
  version: string | null | undefined,
  action: Parameters<typeof notifyAdminInventoryChange>[0],
  id?: Parameters<typeof notifyAdminInventoryChange>[1],
  edit?: NonNullable<Parameters<typeof invalidateCatalogCaches>[1]>['edit'],
) {
  clearEditableImageCache();
  invalidateCatalogCaches(version, edit ? { vehicleId: id, edit } : { vehicleId: id });
  notifyAdminInventoryChange(action, id);
}

export class UnconfirmedVehicleWrite extends Error {}

export function wasVehicleWriteRejected(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'status' in error &&
    typeof error.status === 'number' && error.status >= 400 && error.status < 500 && ![408, 425, 429].includes(error.status);
}

export function parseVehicleWriteReceipt<Result>(schema: ZodType<Result>, value: unknown): Result {
  const result = schema.safeParse(value);
  if (!result.success) {
    throw new UnconfirmedVehicleWrite('No se pudo confirmar la operación. Revisá el inventario antes de volver a intentarlo.');
  }
  return result.data;
}
