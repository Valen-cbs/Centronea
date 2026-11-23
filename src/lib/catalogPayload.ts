import type { AdminVehicleRow, CatalogPage, PublicVehicleRow } from '../types/catalog.js';

export function isVehicleRow(value: unknown): value is PublicVehicleRow {
  return typeof value === 'object' && value !== null && 'id' in value &&
    (typeof value.id === 'string' || typeof value.id === 'number');
}

export function isAdminVehicleDetail(value: unknown): value is AdminVehicleRow {
  return isVehicleRow(value) && Object.hasOwn(value, 'propietario') && Object.hasOwn(value, 'fotos_historial') &&
    (Array.isArray(value.fotos) || value.fotos === null) && (value.fotos?.length ?? 0) >= Number(value.fotos_total ?? 0);
}

export function isCatalogPage(value: unknown): value is CatalogPage {
  return typeof value === 'object' && value !== null &&
    'total' in value && typeof value.total === 'number' && Number.isFinite(value.total) &&
    'data' in value && Array.isArray(value.data) && value.data.every(isVehicleRow);
}
