import { CATALOG_CHANGED_EVENT } from '../lib/catalogCache.js';
import { compareCatalogVersions } from '../lib/catalogRevision.js';
import { adminWork } from '../services/adminWork.js';
import { getAdminDataScope } from '../services/adminDataCache.js';
import { getCachedAdminInventory, getCachedAdminInventoryVersion, selectInventory } from '../services/adminInventory.js';
import { projectAdminInventory } from '../services/adminInventoryProjection.js';
import { useAdminWork } from './useAdminWork.js';
import { useWorkPhotoPreviews } from './useWorkPhotoPreviews.js';
import { normalizeAutoRow } from '../lib/carNormalizer.js';
import { catalogPagination } from '../lib/catalogPagination.js';
import type { CatalogPage, AdminVehicleRow } from '../types/catalog.js';
import { fetchAdminAutosRows, getCachedAdminCatalog, clearAdminCatalogCache } from '../services/catalogService.js';
import { useVehiclesQuery } from './useVehiclesQuery.js';
import { useAutosMutations } from './useAutosMutations.js';
import { useCallback, useEffect, useMemo, useRef } from 'react';
import { subscribeToAdminInventory } from '../services/adminInventoryEvents.js';
import { measureAdminOperation } from '../lib/adminTiming.js';
import type { InventoryFilters } from '../types/catalog.js';

const readRetainedInventory = (filters: InventoryFilters) => getCachedAdminCatalog(filters, { allowStale: true });
const FOCUS_REVALIDATION_INTERVAL_MS = 30_000;
const PHOTO_REVALIDATION_DELAY_MS = 150;

/**
 * Hook especializado para la administración de vehículos.
 * Principio GRASP: Controlador de vista protegida que combina la consulta completa
 * de fotos con las capacidades de mutación.
 */
export function useAdminInventoryRows(filters: InventoryFilters = {}, { enabled = true } = {}) {
  const lastFocusRefresh = useRef<number | null>(null);
  const { refetch: fetchRows, removeAutos, ...query } = useVehiclesQuery({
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
    let photoRefresh: ReturnType<typeof setTimeout> | undefined;
    const refresh = () => {
      clearTimeout(photoRefresh);
      photoRefresh = undefined;
      void measureAdminOperation('inventory-revalidate', () => fetchRows({ quiet: true }));
    };
    const unsubscribe = subscribeToAdminInventory(({ action, id }) => {
      if (action === 'photo') {
        clearTimeout(photoRefresh);
        photoRefresh = setTimeout(refresh, PHOTO_REVALIDATION_DELAY_MS);
        return;
      }
      if (action === 'revalidate') {
        const now = Date.now();
        if (lastFocusRefresh.current !== null && now - lastFocusRefresh.current < FOCUS_REVALIDATION_INTERVAL_MS) return;
        lastFocusRefresh.current = now;
        void fetchRows({ force: true });
        return;
      }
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
      refresh();
    });
    return () => { clearTimeout(photoRefresh); unsubscribe(); };
  }, [enabled, filters.trash, filters.sold, fetchRows, removeAutos]);

  useEffect(() => {
    if (!enabled) return;
    const reprice = (event: Event) => {
      if ((event as CustomEvent<{ pricingOnly?: boolean }>).detail?.pricingOnly) void fetchRows({ quiet: true });
    };
    window.addEventListener(CATALOG_CHANGED_EVENT, reprice);
    return () => window.removeEventListener(CATALOG_CHANGED_EVENT, reprice);
  }, [enabled, fetchRows]);

  const work = useAdminWork();
  const previews = useWorkPhotoPreviews(work);
  const scope = getAdminDataScope();
  const base = useRef<{ scope: string | null; value: CatalogPage<AdminVehicleRow> | null }>({ scope, value: null });
  if (base.current.scope !== scope) base.current = { scope, value: null };
  const options = { allowStale: true };
  const latestVersion = enabled ? getCachedAdminInventoryVersion(options) : null;
  if (enabled && (!base.current.value || (latestVersion != null && latestVersion !== base.current.value.version))) {
    const latest = getCachedAdminInventory(options);
    if (latest) base.current.value = latest;
  }
  const retained = base.current.value;
  const projection = useMemo(() => retained && projectAdminInventory(retained, work, previews), [retained, work, previews]);
  useEffect(() => {
    if (latestVersion == null) return;
    const ids = work.filter(entry => entry.status === 'confirmed' && entry.command.kind !== 'rate' &&
      entry.receipt?.version && compareCatalogVersions(latestVersion, entry.receipt.version) >= 0).slice(0, -30).map(entry => entry.id);
    if (ids.length) void adminWork.forgetConfirmed(ids).catch(() => {});
  }, [latestVersion, work]);
  let projected = enabled && projection && projection !== retained
    ? selectInventory(projection, { ...filters, sortBy: filters.sortBy ?? 'published_desc' })
    : null;
  if (enabled && !retained && !query.loading && work.length) {
    const page = { data: query.autos, total: query.autos.length, version: query.dataVersion };
    const editedPage = projectAdminInventory(page, work, previews);
    if (editedPage !== page) {
      const selected = selectInventory(editedPage, { ...filters, page: 1, sortBy: filters.sortBy ?? 'published_desc' });
      projected = { ...selected, total: Math.max(0, query.pagination.total + selected.total - query.autos.length) };
    }
  }
  return {
    ...query,
    ...(projected ? { autos: projected.data.flatMap(row => { const auto = normalizeAutoRow(row); return auto ? [auto] : []; }), loading: false, isNavigating: false,
      pagination: catalogPagination(projected.total, query.pagination) } : {}),
    completeInventory: projection,
    confirmedInventory: retained,
    refetch,
  };
}

export function useAdminAutos(filters: InventoryFilters = {}, options = {}) {
  const { error: queryError, ...query } = useAdminInventoryRows(filters, options);
  const {
    saving,
    pendingAction,
    mutationError,
    createAuto,
    deleteAuto,
    restoreAuto,
    emptyTrash,
    markSold,
    unmarkSold,
    permanentlyDelete,
  } = useAutosMutations();

  const error = queryError || mutationError;

  return {
    ...query,
    saving,
    pendingAction,
    error,
    queryError,
    createAuto,
    deleteAuto,
    restoreAuto,
    emptyTrash,
    markSold,
    unmarkSold,
    permanentlyDelete,
  };
}
