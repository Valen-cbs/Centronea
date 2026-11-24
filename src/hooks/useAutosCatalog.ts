import { DEFAULT_PAGE_SIZE } from '../../shared/constants.js';
import { useCallback, useEffect, useRef, useState } from 'react';
import { parseOptionalNumber } from '../lib/carNormalizer.js';
import { fetchAutosRows, getCachedCatalogQuery, getCatalogSnapshotForFilters } from '../services/catalogService.js';
import { readCatalogSnapshot, getStoredCatalogVersion, CATALOG_CHANGED_EVENT } from '../lib/catalogCache.js';
import { isCatalogVersionBehind, latestCatalogVersion } from '../lib/catalogRevision.js';
import { useVehiclesQuery } from './useVehiclesQuery.js';
import { useCatalogRevalidation } from './useCatalogRevalidation.js';
import { useConfig } from '../contexts/ConfigContext.jsx';
import type { CatalogPage, CatalogVersion, CatalogVersionChange, InventoryFilters } from '../types/catalog.js';

/** Muestra el snapshot inmediatamente y revalida con la URL pública limpia. */
export function useAutosCatalog(filters: InventoryFilters = {}) {
  const { catalogVersion } = useConfig() || {};
  const activeVersion = latestCatalogVersion(getStoredCatalogVersion(), catalogVersion);
  const knownVersion = useRef(activeVersion);
  knownVersion.current = activeVersion;
  const requestKey = JSON.stringify(filters);
  const queryRef = useRef<ReturnType<typeof useVehiclesQuery> | null>(null);
  const fetchedRevision = useRef<{ received: boolean; version: CatalogVersion | null }>({ received: false, version: null });
  const acceptedRevision = useRef<CatalogVersion | null>(null);
  const { observe, reset } = useCatalogRevalidation(() => queryRef.current?.refetch({ force: true }), requestKey);

  const isDefaultView =
    !filters.query?.trim() &&
    (!filters.estado || filters.estado === 'Todos') &&
    !filters.tipo_vehiculo &&
    (!filters.sortBy || filters.sortBy === 'price_desc') &&
    (!filters.page || Number(filters.page) === 1) &&
    (!filters.pageSize || Number(filters.pageSize) === DEFAULT_PAGE_SIZE) &&
    parseOptionalNumber(filters.minPrice) === null &&
    parseOptionalNumber(filters.maxPrice) === null &&
    !filters.currency;

  const [initialSnapshot] = useState(() => {
    const filteredSnapshot = getCatalogSnapshotForFilters(filters);
    if (filteredSnapshot) return filteredSnapshot;
    if (!isDefaultView) return null;
    return getCachedCatalogQuery({}) || readCatalogSnapshot();
  });

  const handleDataFetched = useCallback((result: CatalogPage | null) => {
    fetchedRevision.current = { received: true, version: result?.version ?? null };
    const expected = latestCatalogVersion(getStoredCatalogVersion(), knownVersion.current, acceptedRevision.current);
    observe(result?.version, expected);
    if (isCatalogVersionBehind(result?.version, acceptedRevision.current)) return false;
    acceptedRevision.current = result?.version ?? null;
  }, [observe]);

  const readRetainedSnapshot = useCallback((query: InventoryFilters) => {
    const retained = getCatalogSnapshotForFilters(query, { allowStale: true });
    return isCatalogVersionBehind(retained?.version, acceptedRevision.current) ? null : retained;
  }, []);

  const queryResult = useVehiclesQuery({
    filters,
    fetcher: fetchAutosRows,
    defaultSortBy: 'price_desc',
    initialSnapshot,
    isDefaultView,
    onDataFetched: handleDataFetched,
    readRetainedSnapshot,
  });
  if (!isCatalogVersionBehind(queryResult.dataVersion, acceptedRevision.current)) {
    acceptedRevision.current = queryResult.dataVersion ?? null;
  }
  queryRef.current = queryResult;
  const { refetch } = queryResult;
  const lastKnownVersion = useRef<CatalogVersion | null | undefined>(activeVersion);

  useEffect(() => {
    if (!activeVersion || activeVersion === lastKnownVersion.current) return;
    lastKnownVersion.current = activeVersion;
    // Si /config termina primero, el fetch inicial ya verificará esta versión.
    if (fetchedRevision.current.received && isCatalogVersionBehind(fetchedRevision.current.version, activeVersion)) {
      reset();
      refetch();
    }
  }, [activeVersion, refetch, reset]);

  useEffect(() => {
    const handleVersionEvent = (event: CustomEvent<CatalogVersionChange>) => {
      const version = event.detail?.version;
      const changed = version && lastKnownVersion.current && version !== lastKnownVersion.current;
      const initialMismatch = version && fetchedRevision.current.received &&
        isCatalogVersionBehind(fetchedRevision.current.version, version);
      lastKnownVersion.current = version || lastKnownVersion.current;
      if (event.detail?.invalidated || event.detail?.refreshed || changed || initialMismatch) {
        reset();
        refetch();
      }
    };
    window.addEventListener(CATALOG_CHANGED_EVENT, handleVersionEvent);
    return () => window.removeEventListener(CATALOG_CHANGED_EVENT, handleVersionEvent);
  }, [refetch, reset]);

  return { ...queryResult, error: queryResult.autos.length ? '' : queryResult.error };
}
