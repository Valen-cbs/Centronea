import { useSyncExternalStore } from 'react';
import { adminVehicleWork, vehicleWorkKey } from '../services/adminVehicleWork.js';
import type { VehicleId } from '../types/catalog.js';

export function useAdminVehicleWork(id?: VehicleId | null) {
  const key = vehicleWorkKey(id);
  return useSyncExternalStore(adminVehicleWork.subscribe, () => adminVehicleWork.get(key), () => undefined);
}
