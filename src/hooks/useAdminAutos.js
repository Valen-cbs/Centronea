import { fetchAdminAutosRows } from '../services/catalogService.js';
import { useVehiclesQuery } from './useVehiclesQuery.js';
import { useAutosMutations } from './useAutosMutations.js';

/**
 * Hook especializado para la administración de vehículos.
 * Principio GRASP: Controlador de vista protegida que combina la consulta completa
 * de fotos con las capacidades de mutación.
 */
export function useAdminAutos(filters = {}) {
  const { autos, loading, error: queryError, pagination, refetch } = useVehiclesQuery({
    filters: { ...filters, photos: 'all' },
    fetcher: fetchAdminAutosRows,
    defaultSortBy: 'published_desc',
  });

  const {
    saving,
    mutationError,
    createAuto,
    updateAuto,
    deleteAuto,
    restoreAuto,
    emptyTrash,
    markSold,
    unmarkSold,
    permanentlyDelete,
  } = useAutosMutations(refetch);

  const error = queryError || mutationError;

  return {
    autos,
    loading,
    saving,
    error,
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
