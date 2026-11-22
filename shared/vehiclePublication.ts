export const CAR_STATES = ['Usado', 'Nuevo', 'Reservado', 'Disponible'] as const;
export type CarState = typeof CAR_STATES[number];

interface VehiclePublication {
  estado?: string | null;
  sold_at?: string | Date | null;
  deleted_at?: string | Date | null;
}

export function requiresRepublishCondition(vehicle: VehiclePublication): boolean {
  return vehicle.estado === 'Vendido';
}

export function isSoldVehicle(vehicle: VehiclePublication): boolean {
  return Boolean(vehicle.sold_at) || requiresRepublishCondition(vehicle);
}

export function isPublishedVehicle(vehicle: VehiclePublication): boolean {
  return !vehicle.deleted_at && !isSoldVehicle(vehicle);
}
