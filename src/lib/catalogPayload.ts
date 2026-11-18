import type { CatalogPage, PublicVehicleRow } from '../types/catalog.js';

export function isVehicleRow(value: unknown): value is PublicVehicleRow {
  return typeof value === 'object' && value !== null && 'id' in value &&
    (typeof value.id === 'string' || typeof value.id === 'number');
}

export function isCatalogPage(value: unknown): value is CatalogPage {
  return typeof value === 'object' && value !== null &&
    'total' in value && typeof value.total === 'number' && Number.isFinite(value.total) &&
    'data' in value && Array.isArray(value.data) && value.data.every(isVehicleRow);
}
