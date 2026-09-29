export const VEHICLE_TYPES = ['auto', 'moto', 'camioneta', 'utilitario'];

export function isVehicleType(value) {
  return VEHICLE_TYPES.includes(value);
}
