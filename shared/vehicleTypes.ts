export const VEHICLE_TYPES = ['auto', 'moto', 'camioneta', 'utilitario'] as const;
export type VehicleType = typeof VEHICLE_TYPES[number];

export function isVehicleType(value: unknown): value is VehicleType {
  return VEHICLE_TYPES.some(type => type === value);
}
