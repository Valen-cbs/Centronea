import type { AdminVehicleRow } from '../types/catalog.js';

/** Estado editable: conserva cadenas vacías hasta la validación del envío. */
export function createCarFormValues(car?: Partial<AdminVehicleRow> | null) {
  const safeCar = car || {};
  const estado = safeCar.estado ?? 'Usado';
  return {
    propietario: safeCar.propietario ?? '',
    propietario_entidad: safeCar.propietario_entidad ?? '',
    marca: safeCar.marca ?? '',
    modelo: safeCar.modelo ?? '',
    color: safeCar.color ?? '',
    combustible: safeCar.combustible ?? '',
    transmision: safeCar.transmision ?? '',
    ubicacion: safeCar.ubicacion ?? 'Resistencia, Chaco',
    anio: safeCar.anio ?? '',
    kilometros: safeCar.kilometros ?? (safeCar.id || estado === 'Nuevo' ? 0 : ''),
    precio: safeCar.precio ?? '',
    precio_ars: safeCar.precio_ars ?? '',
    descripcion: safeCar.descripcion ?? '',
    estado,
    tipo_vehiculo: safeCar.tipo_vehiculo ?? 'auto',
  };
}

export type CarFormValues = ReturnType<typeof createCarFormValues>;

export function changeCarField<Field extends keyof CarFormValues>(previous: CarFormValues, field: Field, value: CarFormValues[Field]) {
  const next = { ...previous, [field]: value };
  if (field === 'estado' && value === 'Nuevo' &&
      (previous.kilometros === '' || previous.kilometros == null)) {
    next.kilometros = 0;
  }
  return next;
}

export function clearCarFieldError(errors: Record<string, string>, field: string) {
  const next = { ...errors };
  delete next[field];
  if (field === 'precio' || field === 'precio_ars') delete next.precio;
  return next;
}
