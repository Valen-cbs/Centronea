import { createAdminCommandExecutor } from './adminCommands.js';
import { exchangeRateReceiptSchema, EXCHANGE_RATE_KEY } from '../../shared/exchangeRate.js';
import { z } from 'zod';
import { api } from '../lib/apiClient.js';
import { parseVehicleWriteReceipt } from './vehicleMutationEffects.js';
import { deleteCar, emptyTrashCars, markCarSold, permanentlyDeleteCar, restoreCar, saveCar, unmarkCarSold } from './carService.js';
import { assignCarOwner, commitCarPhoto, restoreCarPhoto } from './vehicleCommands.js';

const currentRateSchema = z.object({ value: z.string().nullable(), revision: z.string().regex(/^(?:\d{1,19}|missing)$/), version: z.string().nullable() });
export async function readAdminExchangeRate() {
  return currentRateSchema.parse(await api.get('/api/config', { scope: 'admin', view: 'exchange-rate' }));
}

export const executeAdminCommand = createAdminCommandExecutor({
  save: saveCar,
  crop: commitCarPhoto,
  restorePhoto: restoreCarPhoto,
  assignOwner: assignCarOwner,
  moves: { trash: deleteCar, restore: restoreCar, sell: markCarSold, unsell: unmarkCarSold, 'permanent-delete': permanentlyDeleteCar },
  emptyTrash: emptyTrashCars,
  async rate(value, revision, id) {
    return parseVehicleWriteReceipt(exchangeRateReceiptSchema, await api.put('/api/config', { clave: EXCHANGE_RATE_KEY, valor: value }, {
      headers: { 'X-Admin-Operation': id, ...(revision ? { 'X-Exchange-Rate-Revision': revision } : {}) },
    }));
  },
});
