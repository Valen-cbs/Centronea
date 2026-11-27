// Contrato público cerrado: toda columna nueva permanece privada por defecto.
export const PUBLIC_AUTO_FIELDS = Object.freeze([
  'id', 'marca', 'modelo', 'color', 'combustible', 'transmision', 'ubicacion',
  'anio', 'kilometros', 'precio', 'precio_ars', 'descripcion', 'estado',
  'tipo_vehiculo', 'fotos', 'fotos_total', 'financiacion_detalle', 'revision', 'version', 'photoRevision',
] as const);

type PublicAutoField = typeof PUBLIC_AUTO_FIELDS[number];
type PublicProjection<Auto> = Partial<Pick<Auto, Extract<PublicAutoField, keyof Auto>>>;

export function toPublicAuto<Auto extends object>(auto: Auto): PublicProjection<Auto> {
  return Object.fromEntries(PUBLIC_AUTO_FIELDS.filter(key => Object.hasOwn(auto, key))
    .map(key => [key, auto[key as keyof Auto]])) as PublicProjection<Auto>;
}
