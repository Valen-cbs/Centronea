import { fetchAdminAutosRows, getCachedAdminCatalog, clearAdminCatalogCache } from '../services/catalogService.js';
import { useVehiclesQuery } from './useVehiclesQuery.js';
import { useAutosMutations } from './useAutosMutations.js';
import { useCallback, useEffect } from 'react';
import { subscribeToAdminInventory } from '../services/adminInventoryEvents.js';
import type { InventoryFilters } from '../types/catalog.js';

const readRetainedInventory = (filters: InventoryFilters) => getCachedAdminCatalog(filters, { allowStale: true });

/**
 * Hook especializado para la administración de vehículos.
 * Principio GRASP: Controlador de vista protegida que combina la consulta completa
 * de fotos con las capacidades de mutación.
 */
export function useAdminAutos(filters: InventoryFilters = {}, { enabled = true } = {}) {
  const { autos, loading, isNavigating, error: queryError, pagination, refetch: fetchRows, removeAutos } = useVehiclesQuery({
    filters: { ...filters, photos: 'all' },
    fetcher: fetchAdminAutosRows,
    readCachedSnapshot: getCachedAdminCatalog,
    readRetainedSnapshot: readRetainedInventory,
    defaultSortBy: 'published_desc',
    enabled,
  });
  const refetch = useCallback(() => {
    clearAdminCatalogCache();
    return fetchRows();
  }, [fetchRows]);

  useEffect(() => {
    if (!enabled) return;
    return subscribeToAdminInventory(({ action, id }) => {
      const inTrash = filters.trash === 'only';
      const inSold = filters.sold === 'only';
      if (action === 'empty-trash' && inTrash) removeAutos(null);
      else if (id && (action === 'permanent-delete' ||
        (action === 'delete' && !inTrash) || (action === 'restore' && inTrash) ||
        (action === 'sell' && !inTrash && !inSold) || (action === 'unsell' && inSold))) {
        removeAutos(new Set([id]));
      }
      // El emisor invalida la escritura antes de notificar. Reusar la lectura
      // compartida también si otra vista ya comenzó la revalidación.
      void fetchRows();
    });
  }, [enabled, filters.trash, filters.sold, fetchRows, removeAutos]);

  const {
    saving,
    pendingAction,
    mutationError,
    createAuto,
    updateAuto,
    deleteAuto,
    restoreAuto,
    emptyTrash,
    markSold,
    unmarkSold,
    permanentlyDelete,
  } = useAutosMutations();

  const error = queryError || mutationError;

  return {
    autos,
    loading,
    isNavigating,
    saving,
    pendingAction,
    error,
    queryError,
    pagination,
    refetch,
    createAuto,
    updateAuto,
    deleteAuto,
    restoreAuto,
    emptyTrash,
    markSold,
    unmarkSold,
    permanentlyDelete,
  };
}
