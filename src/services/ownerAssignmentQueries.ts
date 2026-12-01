import { api } from '../lib/apiClient.js';
import { parseOptionalNumber } from '../lib/carNormalizer.js';
import { isVehicleRow } from '../lib/catalogPayload.js';
import { adminReadCache } from './adminDataCache.js';
import type { AdminReadCache } from './adminDataCache.js';
import { getCachedAdminInventory, joinPendingAdminInventory } from './adminInventory.js';
import type { AdminVehicleRow, CatalogPage } from '../types/catalog.js';
import type { CachePeekOptions } from '../lib/readCache.js';
import { CacheScopeChangedError } from '../lib/readCache.js';

export type OwnerAssignmentCandidate = Pick<AdminVehicleRow,
  'id' | 'marca' | 'modelo' | 'anio' | 'color' | 'kilometros' | 'estado' | 'deleted_at' | 'sold_at'> & { cover?: string };

const QUEUE_KEY = 'inventory:owner-assignment';

export interface OwnerAssignmentReader {
  peek(options?: CachePeekOptions): OwnerAssignmentCandidate[] | null;
  read(options?: { force?: boolean }): Promise<OwnerAssignmentCandidate[]>;
}

function assignmentCandidate({ id, marca, modelo, anio, color, kilometros, estado, deleted_at, sold_at, fotos }: AdminVehicleRow): OwnerAssignmentCandidate {
  const cover = Array.isArray(fotos) && typeof fotos[0] === 'string' ? fotos[0] : undefined;
  return { id, marca, modelo, anio, color, kilometros, estado, deleted_at, sold_at, cover };
}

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
  ).map(assignmentCandidate);
}

type OwnerAssignmentDependencies = {
  cache: Pick<AdminReadCache, 'peek' | 'joinPending' | 'read'>;
  peekInventory(options?: CachePeekOptions): CatalogPage<AdminVehicleRow> | null;
  joinInventory(): Promise<CatalogPage<AdminVehicleRow> | null> | null;
  readUnassigned(): Promise<OwnerAssignmentCandidate[]>;
};

export function createOwnerAssignmentQueries({ cache, peekInventory, joinInventory, readUnassigned }: OwnerAssignmentDependencies): OwnerAssignmentReader {
  function peek(options?: CachePeekOptions): OwnerAssignmentCandidate[] | null {
    return projectQueue(peekInventory()) ?? cache.peek<OwnerAssignmentCandidate[]>(QUEUE_KEY)
      ?? (options?.allowStale
        ? projectQueue(peekInventory(options)) ?? cache.peek<OwnerAssignmentCandidate[]>(QUEUE_KEY, undefined, options)
        : null);
  }

  return {
    peek,
    async read({ force = false }: { force?: boolean } = {}): Promise<OwnerAssignmentCandidate[]> {
      if (!force) {
        const cached = peek();
        if (cached !== null) return cached;
        const pendingQueue = cache.joinPending<OwnerAssignmentCandidate[]>(QUEUE_KEY);
        if (pendingQueue) return pendingQueue;

        const pendingInventory = joinInventory();
        if (pendingInventory) {
          const inventory = await pendingInventory.catch((error: unknown) => {
            if (error instanceof CacheScopeChangedError) throw error;
            return null;
          });
          const projected = projectQueue(inventory);
          if (projected !== null) return projected;
        }
      }
      return cache.read(QUEUE_KEY, readUnassigned, { force });
    },
  };
}

const queries = createOwnerAssignmentQueries({
  cache: adminReadCache,
  peekInventory: getCachedAdminInventory,
  joinInventory: joinPendingAdminInventory,
  async readUnassigned() {
    const result = await api.get<{ data?: unknown }>('/api/autos', { action: 'unassigned' }, { admin: true });
    if (!Array.isArray(result?.data) || !result.data.every(isVehicleRow)) {
      throw new Error('Respuesta inválida de los vehículos pendientes.');
    }
    return result.data.map(assignmentCandidate);
  },
});

export const getCachedUnassignedCars = queries.peek;
export const fetchUnassignedCars = queries.read;
