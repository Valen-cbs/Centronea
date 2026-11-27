import type { AdminVehicleRow, PhotoHistory, VehicleId } from './catalog.js';

/** Modelo que devuelve el normalizador para la vista. */
export interface AutoCatalogItem {
  id: VehicleId;
  marca: string;
  modelo: string;
  color: string;
  combustible: string;
  transmision: string;
  ubicacion: string;
  anio: number | null;
  kilometros: number | null;
  precio: number | null;
  precio_ars: number | null;
  descripcion: string;
  estado: string;
  tipo_vehiculo: string;
  fotos: string[];
  fotos_historial?: PhotoHistory;
  fotos_total: number;
  hasMultiplePhotos: boolean;
  primaryPhoto: string | undefined;
  revision?: string;
  photoRevision?: string;
  edit_revision?: string;
  version?: string;
  deleted_at?: string | null;
  sold_at?: string | null;
  propietario?: AdminVehicleRow['propietario'];
  propietario_entidad?: string | null;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
}
