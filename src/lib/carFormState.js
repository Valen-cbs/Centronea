/** Estado editable: conserva cadenas vacías hasta la validación del envío. */
export function createCarFormValues(car = {}) {
  const estado = car.estado ?? 'Usado';
  return {
    marca: car.marca ?? '',
    modelo: car.modelo ?? '',
    color: car.color ?? '',
    combustible: car.combustible ?? '',
    transmision: car.transmision ?? '',
    ubicacion: car.ubicacion ?? 'Resistencia, Chaco',
    anio: car.anio ?? '',
    kilometros: car.kilometros ?? (estado === 'Nuevo' ? 0 : ''),
    precio: car.precio ?? '',
    precio_ars: car.precio_ars ?? '',
    descripcion: car.descripcion ?? '',
    estado,
    tipo_vehiculo: car.tipo_vehiculo ?? 'auto',
  };
}

export function changeCarField(previous, field, value) {
  const next = { ...previous, [field]: value };
  if (field === 'estado' && value === 'Nuevo' &&
      (previous.kilometros === '' || previous.kilometros == null)) {
    next.kilometros = 0;
  }
  return next;
}

export function clearCarFieldError(errors, field) {
  const next = { ...errors };
  delete next[field];
  if (field === 'precio' || field === 'precio_ars') delete next.precio;
  return next;
}
