import { isCarOwner } from '../../shared/carOwners.js';
import { parseOptionalNumber } from './carNormalizer.js';
import type { AdminVehicleRow, CatalogPage, PublicVehicleRow } from '../types/catalog.js';

const textFields = ['marca', 'modelo', 'color', 'combustible', 'transmision', 'ubicacion',
  'descripcion', 'estado', 'tipo_vehiculo', 'financiacion_detalle'] as const;
const numericFields = ['anio', 'kilometros', 'precio', 'precio_ars', 'fotos_total'] as const;
const privateTextFields = ['fecha_agregacion', 'updated_at', 'deleted_at', 'sold_at', 'propietario_entidad'] as const;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isIdentifier(value: unknown): value is string | number {
  return (typeof value === 'string' && value.trim().length > 0) ||
    (typeof value === 'number' && Number.isFinite(value));
}

function isNumericInput(value: unknown): boolean {
  return value == null ||
    (typeof value === 'number' && Number.isFinite(value)) ||
    (typeof value === 'string' &&
      (/^(?:null|undefined)?$/i.test(value.trim()) || parseOptionalNumber(value) !== null));
}

function isPhotoItem(value: unknown): boolean {
  return typeof value === 'string' || (isRecord(value) && typeof value.url === 'string');
}

/** Admite el arreglo actual y las representaciones históricas que normaliza el catálogo. */
function isPhotoCollection(value: unknown): boolean {
  if (value == null) return true;
  if (Array.isArray(value)) return value.every(isPhotoItem);
  if (typeof value === 'string') {
    try {
      const decoded: unknown = JSON.parse(value);
      return decoded === null || isPhotoItem(decoded) || (Array.isArray(decoded) && decoded.every(isPhotoItem));
    } catch {
      return true;
    }
  }
  return isPhotoItem(value);
}

export function isVehicleRow(value: unknown): value is PublicVehicleRow {
  return isRecord(value) && isIdentifier(value.id) &&
    textFields.every(field => value[field] == null || typeof value[field] === 'string') &&
    numericFields.every(field => isNumericInput(value[field])) &&
    isPhotoCollection(value.fotos) &&
    (value.photoRevision === undefined || typeof value.photoRevision === 'string') &&
    (value.revision == null || isIdentifier(value.revision)) &&
    (value.version == null || isIdentifier(value.version));
}

function isPhotoHistory(value: unknown): boolean {
  return isRecord(value) && Object.values(value).every(entries => Array.isArray(entries) &&
    entries.every(entry => isRecord(entry) && typeof entry.url === 'string' && typeof entry.savedAt === 'string'));
}

export function isAdminVehicleRow(value: unknown): value is AdminVehicleRow {
  if (!isRecord(value) || !isVehicleRow(value)) return false;
  return privateTextFields.every(field => value[field] == null || typeof value[field] === 'string') &&
    (value.edit_revision === undefined || typeof value.edit_revision === 'string') &&
    (value.propietario == null || isCarOwner(value.propietario)) &&
    (value.fotos_historial == null || isPhotoHistory(value.fotos_historial));
}

export function isAdminVehicleDetail(value: unknown): value is AdminVehicleRow {
  if (!isAdminVehicleRow(value) || value.propietario === undefined || value.fotos_historial === undefined) return false;
  return (value.fotos === null || Array.isArray(value.fotos)) &&
    (value.fotos?.length ?? 0) >= (parseOptionalNumber(value.fotos_total) ?? 0);
}

function isPage<Row extends PublicVehicleRow>(value: unknown, isRow: (row: unknown) => row is Row): value is CatalogPage<Row> {
  return isRecord(value) && typeof value.total === 'number' && Number.isSafeInteger(value.total) && value.total >= 0 &&
    Array.isArray(value.data) && value.data.length <= value.total && value.data.every(isRow) &&
    (value.version == null || isIdentifier(value.version)) && isNumericInput(value.exchangeRate);
}

export const isCatalogPage = (value: unknown): value is CatalogPage => isPage(value, isVehicleRow);
export const isAdminCatalogPage = (value: unknown): value is CatalogPage<AdminVehicleRow> => isPage(value, isAdminVehicleRow);

export function isPhotoSnapshot(value: unknown): value is {
  fotos: unknown; revision?: PublicVehicleRow['revision']; photoRevision?: string;
} {
  return isRecord(value) && Object.hasOwn(value, 'fotos') && isPhotoCollection(value.fotos) &&
    (value.revision == null || isIdentifier(value.revision)) &&
    (value.photoRevision === undefined || typeof value.photoRevision === 'string');
}
