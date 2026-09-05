import { useAutosCatalog, fetchAutoPhotosById } from './useAutosCatalog.js';
import { useAutosMutations, normalizePayload } from './useAutosMutations.js';
import { useAdminAutos } from './useAdminAutos.js';

export { fetchAutoPhotosById, normalizePayload, useAutosCatalog, useAutosMutations, useAdminAutos };

/**
 * Hook Façade para compatibilidad y conveniencia.
 * Aplica el patrón Façade (GRASP) delegando la responsabilidad a
 * useAdminAutos o useAutosCatalog según el tipo de consulta requerida.
 */
export function useAutos(filters = {}) {
  if (filters.photos === 'all') {
    return useAdminAutos(filters);
  }

  const catalog = useAutosCatalog(filters);
  const mutations = useAutosMutations(catalog.refetch);

  return {
    ...catalog,
    ...mutations,
    error: catalog.error || mutations.mutationError,
  };
}
