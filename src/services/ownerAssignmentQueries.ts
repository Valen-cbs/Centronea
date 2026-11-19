import { api } from '../lib/apiClient.js';
import { parseOptionalNumber } from '../lib/carNormalizer.js';
import { isVehicleRow } from '../lib/catalogPayload.js';
import { getCachedAdminData, readAdminData } from './adminDataCache.js';
import { fetchAdminInventorySnapshot, getCachedAdminInventory } from './adminInventory.js';
import type { AdminVehicleRow, CatalogPage } from '../types/catalog.js';

export type OwnerAssignmentCandidate = Pick<AdminVehicleRow,
  'id' | 'marca' | 'modelo' | 'anio' | 'color' | 'kilometros' | 'estado' | 'deleted_at' | 'sold_at' | 'fotos'>;

const QUEUE_KEY = 'inventory:owner-assignment';

function projectQueue(inventory: CatalogPage<AdminVehicleRow> | null): OwnerAssignmentCandidate[] | null {
  // Un inventario anterior puede omitir propietario. La ausencia no significa NULL.
  if (!inventory || inventory.data.some(car => car.propietario === undefined)) return null;
  const rate = parseOptionalNumber(inventory.exchangeRate) || null;
  const section = (car: AdminVehicleRow) => car.deleted_at ? 2 : car.sold_at || car.estado === 'Vendido' ? 1 : 0;
  const price = (car: AdminVehicleRow) => {
    const ars = parseOptionalNumber(car.precio_ars);
    const usd = parseOptionalNumber(car.precio);
    return ars ?? (rate !== null && usd !== null ? usd * rate : -Infinity);
  };
  return inventory.data.filter(car => car.propietario === null).sort((a, b) =>
    section(a) - section(b) || price(b) - price(a) || (String(a.id) < String(b.id) ? -1 : String(a.id) > String(b.id) ? 1 : 0),
  ).map(({ id, marca, modelo, anio, color, kilometros, estado, deleted_at, sold_at, fotos }) =>
    ({ id, marca, modelo, anio, color, kilometros, estado, deleted_at, sold_at,
      fotos: Array.isArray(fotos) ? fotos.slice(0, 1) : fotos }));
}

export function getCachedUnassignedCars(): OwnerAssignmentCandidate[] | null {
  return getCachedAdminData<OwnerAssignmentCandidate[]>(QUEUE_KEY) ?? projectQueue(getCachedAdminInventory());
}

export async function fetchUnassignedCars({ force = false }: { force?: boolean } = {}): Promise<OwnerAssignmentCandidate[]> {
  if (!force) {
    const cached = getCachedUnassignedCars();
    if (cached !== null) return cached;
    const projected = projectQueue(await fetchAdminInventorySnapshot());
    if (projected !== null) return projected;
  }
  return readAdminData(QUEUE_KEY, async () => {
    const result = await api.get<{ data?: unknown }>('/api/autos', { action: 'unassigned' }, { admin: true });
    if (!Array.isArray(result?.data) || !result.data.every(isVehicleRow)) {
      throw new Error('Respuesta inválida de los vehículos pendientes.');
    }
    return result.data;
  }, { force });
}
