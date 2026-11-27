import type { AdminVehicleRow } from '../types/catalog.js';
import type { AutoCatalogItem } from '../types/domain.js';

/**
 * Normaliza cualquier entrada de foto a una URL string limpia.
 */
function getPhotoUrl(photo: unknown): string {
  if (!photo) return '';
  if (typeof photo === 'string') return photo.trim();
  if (typeof photo === 'object' && 'url' in photo && typeof photo.url === 'string') return photo.url.trim();
  return '';
}

/**
 * Normaliza colecciones de fotos (arrays, JSON strings o strings individuales).
 * Garantiza un array de strings con URLs válidas.
 */
export function normalizeCarPhotos(photos: unknown): string[] {
  if (!photos) return [];

  if (Array.isArray(photos)) {
    return photos.map(getPhotoUrl).filter(Boolean);
  }

  if (typeof photos === 'string') {
    const trimmed = photos.trim();
    if (!trimmed) return [];

    try {
      const parsed = JSON.parse(trimmed);
      return normalizeCarPhotos(parsed);
    } catch {
      return [trimmed];
    }
  }

  const singleUrl = getPhotoUrl(photos);
  return singleUrl ? [singleUrl] : [];
}

/**
 * Parsea un valor a número finito o null.
 */
export function parseOptionalNumber(value: unknown): number | null {
  if (
    value === '' ||
    value === null ||
    value === undefined ||
    (typeof value === 'string' && value.trim() === '')
  ) {
    return null;
  }

  if (typeof value === 'string') {
    const cleaned = value.trim().toLowerCase().replace(/\s*km$/i, '');
    if (cleaned === '' || cleaned === 'null' || cleaned === 'undefined') {
      return null;
    }
    const parsedCleaned = Number(cleaned);
    if (Number.isFinite(parsedCleaned)) {
      return parsedCleaned;
    }
  }

  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

/**
 * Parsea un entero positivo dentro de un rango máximo.
 * Retorna `fallback` si el valor no es un entero válido >= 1.
 */
export function parsePositiveInteger(value: unknown, fallback: number, max: number): number {
  const parsed = Number.parseInt(String(value), 10);
  if (!Number.isFinite(parsed) || parsed < 1) {
    return fallback;
  }
  return Math.min(parsed, max);
}

/**
 * Verifica si un valor tiene representación numérica finita válida.
 */
export function hasNumericValue(value: unknown) {
  return parseOptionalNumber(value) !== null;
}

const esArNumberFormatter = new Intl.NumberFormat('es-AR', {
  maximumFractionDigits: 0,
});

/**
 * Formatea un número con separación de miles en formato es-AR.
 */
function formatLocalizedNumber(value: unknown) {
  const num = parseOptionalNumber(value);
  if (num === null) return '';
  return esArNumberFormatter.format(num);
}

/**
 * Formatea un número como precio en formato es-AR.
 */
export function formatPrice(value: unknown) {
  return formatLocalizedNumber(value);
}

/**
 * Formatea kilometraje en formato es-AR.
 */
export function formatKilometers(value: unknown) {
  return formatLocalizedNumber(value);
}

/**
 * Transforma la respuesta cruda de la base de datos o API en una entidad Car
 * normalizada y predecible para todo el frontend.
 */
export function normalizeAutoRow(row: AdminVehicleRow): AutoCatalogItem;
export function normalizeAutoRow(row: AdminVehicleRow | null | undefined): AutoCatalogItem | null;
export function normalizeAutoRow(row: AdminVehicleRow | null | undefined): AutoCatalogItem | null {
  if (!row) return null;

  const fotos = normalizeCarPhotos(row.fotos);
  const fotosTotal = Math.max(
    parseOptionalNumber(row.fotos_total) ?? fotos.length,
    fotos.length
  );

  const parsedKm = parseOptionalNumber(row.kilometros);
  const estado = (row.estado || 'Usado').trim();
  // Regla de resiliencia y dominio:
  // Si el vehículo está catalogado como "Nuevo" y el kilometraje es null/undefined (por registros históricos
  // o guardados sin alterar la BD), se garantiza que en el modelo de dominio sea 0 km.
  const kilometros = (estado === 'Nuevo' && parsedKm === null) ? 0 : parsedKm;

  const ubicacionRaw = (row.ubicacion || '').trim();
  const ubicacion = ubicacionRaw || 'Resistencia, Chaco';

  return {
    id: row.id,
    marca: (row.marca || '').trim(),
    modelo: (row.modelo || '').trim(),
    color: (row.color || '').trim(),
    combustible: (row.combustible || '').trim(),
    transmision: (row.transmision || '').trim(),
    ubicacion,
    anio: parseOptionalNumber(row.anio),
    kilometros,
    precio: parseOptionalNumber(row.precio),
    precio_ars: parseOptionalNumber(row.precio_ars),
    descripcion: (row.descripcion || '').trim(),
    estado,
    tipo_vehiculo: row.tipo_vehiculo || 'auto',
    fotos,
    ...(row.fotos_historial ? { fotos_historial: row.fotos_historial } : {}),
    fotos_total: fotosTotal,
    hasMultiplePhotos: fotosTotal > 1,
    primaryPhoto: fotos[0],
    ...(typeof row.edit_revision === 'string' ? { edit_revision: row.edit_revision } : {}),
    ...(row.revision != null ? { revision: String(row.revision) } : {}),
    photoRevision: row.photoRevision,
    ...(row.version != null ? { version: String(row.version) } : {}),
    ...(Object.hasOwn(row, 'deleted_at') ? { deleted_at: row.deleted_at || null } : {}),
    ...(Object.hasOwn(row, 'sold_at') ? { sold_at: row.sold_at || null } : {}),
    ...(Object.hasOwn(row, 'propietario') ? { propietario: row.propietario || null } : {}),
    ...(Object.hasOwn(row, 'propietario_entidad') ? { propietario_entidad: row.propietario_entidad || null } : {}),
  };
}
