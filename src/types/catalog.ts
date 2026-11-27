import type { CarOwner } from '../../shared/carOwners.js';

export type VehicleId = string | number;
export type CatalogVersion = string | number;
export type VehicleRevision = string | number;
export type NumericInput = number | string | null;
export type PhotoHistory = Record<string, { url: string; savedAt: string }[]>;

/** Valores de la API y del snapshot v3, anteriores a la normalización de la vista. */
export interface PublicVehicleRow {
  id: VehicleId;
  marca?: string | null;
  modelo?: string | null;
  color?: string | null;
  combustible?: string | null;
  transmision?: string | null;
  ubicacion?: string | null;
  anio?: NumericInput;
  kilometros?: NumericInput;
  precio?: NumericInput;
  precio_ars?: NumericInput;
  descripcion?: string | null;
  estado?: string | null;
  tipo_vehiculo?: string | null;
  fotos?: unknown;
  fotos_total?: NumericInput;
  financiacion_detalle?: string | null;
  revision?: VehicleRevision | null;
  photoRevision?: string;
  version?: CatalogVersion | null;
}

export interface AdminVehicleRow extends PublicVehicleRow {
  edit_revision?: string;
  fecha_agregacion?: string | null;
  updated_at?: string | null;
  deleted_at?: string | null;
  sold_at?: string | null;
  fotos_historial?: PhotoHistory | null;
  propietario?: CarOwner | null;
  propietario_entidad?: string | null;
}

export interface CatalogFilters {
  rotation?: { period: number; economySlots: number };
  query?: string;
  estado?: string;
  tipo_vehiculo?: string;
  sortBy?: string;
  page?: NumericInput;
  pageSize?: NumericInput;
  minPrice?: NumericInput;
  maxPrice?: NumericInput;
  currency?: string;
}

export interface InventoryFilters extends CatalogFilters {
  photos?: string;
  trash?: string;
  sold?: string;
}

export interface CatalogPage<Row extends PublicVehicleRow = PublicVehicleRow> {
  data: Row[];
  total: number;
  version?: CatalogVersion | null;
  exchangeRate?: NumericInput;
}

export interface PublicCatalogSnapshot extends CatalogPage {
  timestamp: number;
  writtenAt?: number;
  retainedAfterEdit?: true;
  pricingVersion?: string;
}

export interface CatalogVersionChange {
  version?: CatalogVersion | null;
  refreshed?: boolean;
  invalidated?: boolean;
  pricingOnly?: boolean;
  vehicleId?: VehicleId;
}
