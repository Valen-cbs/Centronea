// Contrato público cerrado: toda columna nueva permanece privada por defecto.
export const PUBLIC_AUTO_FIELDS = Object.freeze([
  'id', 'marca', 'modelo', 'color', 'combustible', 'transmision', 'ubicacion',
  'anio', 'kilometros', 'precio', 'precio_ars', 'descripcion', 'estado',
  'tipo_vehiculo', 'fotos', 'fotos_total', 'financiacion_detalle', 'revision', 'version',
]);

export function toPublicAuto(auto) {
  return Object.fromEntries(PUBLIC_AUTO_FIELDS.filter(key => Object.hasOwn(auto, key))
    .map(key => [key, auto[key]]));
}
