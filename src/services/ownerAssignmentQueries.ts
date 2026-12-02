import { api } from '../lib/apiClient.js';
import { normalizeCarPhotos, parseOptionalNumber } from '../lib/carNormalizer.js';
import { isAdminVehicleRow } from '../lib/catalogPayload.js';
import { isCatalogVersionBehind } from '../lib/catalogRevision.js';
import { adminReadCache } from './adminDataCache.js';
import type { AdminReadCache } from './adminDataCache.js';
import { getCachedAdminInventory, joinPendingAdminInventory } from './adminInventory.js';
import type { AdminVehicleRow, CatalogPage, CatalogVersion } from '../types/catalog.js';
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
  const [cover] = normalizeCarPhotos(Array.isArray(fotos) ? fotos.slice(0, 1) : fotos);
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

interface OwnerQueue {
  data: OwnerAssignmentCandidate[];
  version: CatalogVersion | null;
}

function projectNewerInventory(inventory: CatalogPage<AdminVehicleRow> | null, queue: OwnerQueue | null) {
  // Con una API anterior, la lectura directa tiene prioridad hasta que se invalida su entrada.
  return queue && (queue.version === null || !isCatalogVersionBehind(queue.version, inventory?.version))
    ? null : projectQueue(inventory);
}

type OwnerAssignmentDependencies = {
  cache: Pick<AdminReadCache, 'peek' | 'joinPending' | 'read'>;
  peekInventory(options?: CachePeekOptions): CatalogPage<AdminVehicleRow> | null;
  joinInventory(): Promise<CatalogPage<AdminVehicleRow> | null> | null;
  readUnassigned(): Promise<OwnerQueue>;
};

export function createOwnerAssignmentQueries({ cache, peekInventory, joinInventory, readUnassigned }: OwnerAssignmentDependencies): OwnerAssignmentReader {
  const peekQueue = (options?: CachePeekOptions) => cache.peek<OwnerQueue>(QUEUE_KEY, undefined, options);
  const retainedQueue = () => peekQueue({ allowStale: true });

  function peek(options?: CachePeekOptions): OwnerAssignmentCandidate[] | null {
    const retained = retainedQueue();
    return projectNewerInventory(peekInventory(), retained) ?? peekQueue()?.data
      ?? (options?.allowStale ? projectNewerInventory(peekInventory(options), retained) ?? retained?.data ?? null : null);
  }

  return {
    peek,
    async read({ force = false }: { force?: boolean } = {}): Promise<OwnerAssignmentCandidate[]> {
      if (!force) {
        const cached = peek();
        if (cached !== null) return cached;
        const pendingQueue = cache.joinPending<OwnerQueue>(QUEUE_KEY);
        if (pendingQueue) {
          const queue = await pendingQueue;
          return projectNewerInventory(peekInventory(), queue) ?? queue.data;
        }

        const pendingInventory = joinInventory();
        if (pendingInventory) {
          const inventory = await pendingInventory.catch((error: unknown) => {
            if (error instanceof CacheScopeChangedError) throw error;
            return null;
          });
          const projected = projectNewerInventory(inventory, retainedQueue());
          if (projected !== null) return projected;
        }
      }
      const queue = await cache.read(QUEUE_KEY, readUnassigned, { force });
      return projectNewerInventory(peekInventory(), queue) ?? queue.data;
    },
  };
}

const queries = createOwnerAssignmentQueries({
  cache: adminReadCache,
  peekInventory: getCachedAdminInventory,
  joinInventory: joinPendingAdminInventory,
  async readUnassigned() {
    const result = await api.get<{ data?: unknown; version?: unknown }>('/api/autos', { action: 'unassigned' }, { admin: true });
    if (!Array.isArray(result?.data) || !result.data.every(isAdminVehicleRow) ||
        (result.version != null && (typeof result.version !== 'string' || !/^\d+$/.test(result.version)))) {
      throw new Error('Respuesta inválida de los vehículos pendientes.');
    }
    return { data: result.data.map(assignmentCandidate), version: result.version ?? null };
  },
});

export const getCachedUnassignedCars = queries.peek;
export const fetchUnassignedCars = queries.read;
