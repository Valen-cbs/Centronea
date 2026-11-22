import { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { normalizeAutoRow } from '../lib/carNormalizer.js';
import { api } from '../lib/apiClient.js';
import { getAdminSession } from '../lib/adminAuth.js';
import { fetchAdminDetail, getCachedAdminDetail } from '../services/adminDataService.js';
import { subscribeToAdminInventory } from '../services/adminInventoryEvents.js';
import {
  readCatalogSnapshot,
  getCachedDetail,
  saveCachedDetail,
  clearAutoDetailCache,
  getStoredCatalogVersion,
  CATALOG_CHANGED_EVENT,
} from '../lib/catalogCache.js';
import { getCachedPhotos } from '../services/catalogService.js';
import { compareCatalogVersions, isCatalogVersionBehind } from '../lib/catalogRevision.js';
import { useCatalogRevalidation } from './useCatalogRevalidation.js';
import { toPublicAuto } from '../../shared/publicAuto.js';
import { isPublishedVehicle } from '../../shared/vehiclePublication.js';
import { isVehicleRow } from '../lib/catalogPayload.js';
import type { AdminVehicleRow, CatalogVersion, CatalogVersionChange, VehicleId } from '../types/catalog.js';
import type { AutoCatalogItem } from '../types/domain.js';

export { clearAutoDetailCache };

function extendPhotoPreview(row: AutoCatalogItem, photos: unknown): AutoCatalogItem {
  const preview = row.fotos;
  if (Array.isArray(photos) && photos.length > preview.length &&
      photos.length === row.fotos_total && preview.every((url, index) => photos[index] === url)) {
    return { ...row, fotos: photos };
  }
  return row;
}

function selectLatestDetail(candidates: (AdminVehicleRow | null | undefined)[]) {
  const rows = candidates.filter(row => row != null);
  const latest = rows.reduce<AdminVehicleRow | null>((current, candidate) => {
    if (!current) return candidate;
    if (candidate.revision != null && current.revision == null) return candidate;
    const comparison = compareCatalogVersions(candidate.revision, current.revision);
    return comparison > 0 || (comparison === 0 && !isPublishedVehicle(candidate)) ? candidate : current;
  }, null);
  if (!latest || !isPublishedVehicle(latest)) return null;
  const normalized = normalizeAutoRow(latest);
  if (!normalized) return null;
  return rows.reduce((result, candidate) => (
    (candidate.revision ?? null) === (latest.revision ?? null)
      ? extendPhotoPreview(result, candidate.fotos)
      : result
  ), normalized);
}

function latestVersion(versions: (CatalogVersion | null | undefined)[]) {
  return versions.filter(value => value != null).reduce<CatalogVersion | null>((current, candidate) => (
    current == null || compareCatalogVersions(candidate, current) > 0 ? candidate : current
  ), null);
}

export function useAutoDetail(id: VehicleId | undefined, { admin = false, shouldRevalidate }: {
  admin?: boolean;
  shouldRevalidate?: () => boolean;
} = {}) {
  const location = useLocation();
  const adminToken = admin ? getAdminSession()?.token ?? null : null;

  const resolveInitialAuto = useCallback((targetId: VehicleId | undefined) => {
    const routeVehicle: unknown = location.state?.auto;
    const seed = isVehicleRow(routeVehicle) && String(routeVehicle.id) === String(targetId) ? routeVehicle : null;
    // Un formulario sólo reutiliza detalles completos de la misma sesión privada.
    if (admin) {
      if (!adminToken) return null;
      return normalizeAutoRow(getCachedAdminDetail(targetId, seed?.revision, { allowStale: true }) || seed);
    }

    const snapshotRow = readCatalogSnapshot()?.data?.find(row => String(row.id) === String(targetId));
    // Leer el detalle completo antes de considerar el snapshot parcial. Resolver
    // el primer frame nunca debe sobrescribir ese detalle en caché con tres fotos.
    const found = selectLatestDetail([seed, snapshotRow, getCachedDetail(targetId)]);
    if (!found || targetId == null) return null;
    const args: Parameters<typeof getCachedPhotos> = found.revision == null ? [targetId] : [targetId, found.revision];
    const projected: unknown = toPublicAuto(extendPhotoPreview(found, getCachedPhotos(...args)));
    return isVehicleRow(projected) ? normalizeAutoRow(projected) : null;
  }, [location.state, admin, adminToken]);

  // 1. Sincronización instantánea (0ms) ante montajes y cambios de id en navegación interna
  const targetKey = `${id}:${admin ? adminToken || 'missing-session' : 'public'}`;
  const [prevId, setPrevId] = useState(targetKey);
  const [auto, setAuto] = useState(() => resolveInitialAuto(id));
  const [loading, setLoading] = useState(() => admin ? !getCachedAdminDetail(id) : !auto);
  const autoRef = useRef(auto);
  autoRef.current = auto;
  const [error, setError] = useState('');
  const [versionTrigger, setVersionTrigger] = useState(0);
  const refetch = useCallback(() => setVersionTrigger(value => value + 1), []);
  const requestKey = `${id}:${admin ? 'admin' : 'public'}`;
  const { observe, reset } = useCatalogRevalidation(refetch, requestKey);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (admin) {
      if (!adminToken || id == null) return;
      return subscribeToAdminInventory(change => {
        const affected = change.id != null ? String(change.id) === String(id)
          : change.action === 'empty-trash' && Boolean(autoRef.current?.deleted_at);
        if (affected && shouldRevalidate?.() !== false) refetch();
      }, { refreshOnFocus: false });
    }
    const handleVersionChange = (event: CustomEvent<CatalogVersionChange>) => {
      if (event.detail?.pricingOnly) return;
      if (event.detail?.vehicleId != null && String(event.detail.vehicleId) !== String(id)) return;
      if (!event.detail?.invalidated && event.detail?.version == null) return;
      if (shouldRevalidate?.() === false) return;
      reset();
      refetch();
    };
    window.addEventListener(CATALOG_CHANGED_EVENT, handleVersionChange);
    return () => window.removeEventListener(CATALOG_CHANGED_EVENT, handleVersionChange);
  }, [refetch, reset, admin, adminToken, id, shouldRevalidate]);

  // Patrón oficial de React: ajuste síncrono durante render si el id cambia
  // Evita mostrar el auto anterior (stale data) y reevalúa caché de sesión de inmediato
  if (prevId !== targetKey) {
    setPrevId(targetKey);
    const cached = resolveInitialAuto(id);
    setAuto(cached);
    setLoading(admin ? !getCachedAdminDetail(id) : !cached);
    setError('');
  }

  useEffect(() => {
    let isMounted = true;
    const currentTargetId = id;
    const initialData = resolveInitialAuto(currentTargetId);
    const previous = autoRef.current;
    const privatePrevious = admin && previous && String(previous.id) === String(id) ? previous : null;
    const preferredPrivate = privatePrevious && isCatalogVersionBehind(initialData?.revision, privatePrevious.revision)
      ? privatePrevious : initialData ?? privatePrevious;
    const visibleData = admin
      ? preferredPrivate
      : selectLatestDetail([previous, initialData]);
    if (visibleData) setAuto(visibleData);

    const fetchAuto = async () => {
      // Solo mostramos skeleton/loading si no disponemos de datos previos para este auto específico (ni en estado ni en snapshot inicial)
      if (!visibleData || (admin && !getCachedAdminDetail(currentTargetId))) {
        setLoading(true);
      }
      setError('');

      try {
        const normalizedId = Number.isNaN(Number(currentTargetId)) ? currentTargetId : Number(currentTargetId);
        const isAdmin = admin;
        const row: unknown = isAdmin
          ? await fetchAdminDetail(normalizedId)
          : await api.get<unknown>(`/api/autos/${normalizedId}`);

        if (!isMounted) {
          return;
        }

        if (isVehicleRow(row)) {
          if (!isAdmin) {
            const knownAuto = selectLatestDetail([visibleData, resolveInitialAuto(currentTargetId)]);
            const expectedVersion = latestVersion([
              getStoredCatalogVersion(), readCatalogSnapshot()?.version,
              location.state?.auto?.version, knownAuto?.version,
            ]);
            const oldVersion = isCatalogVersionBehind(row.version, expectedVersion);
            const oldRevision = isCatalogVersionBehind(row.revision, knownAuto?.revision);
            if (oldVersion || oldRevision) {
              // El CDN puede servir SWR antiguo mientras actualiza el origen. No
              // degradar la ficha visible ni guardar esa respuesta como reciente.
              if (knownAuto) setAuto(knownAuto);
              else if (isPublishedVehicle(row)) setAuto(normalizeAutoRow(row));
              observe(oldVersion ? row.version : row.revision, oldVersion ? expectedVersion : knownAuto?.revision);
              return;
            }
            if (!isPublishedVehicle(row)) {
              setAuto(null);
              setError('Vehículo no encontrado.');
              return;
            }
            reset();
            saveCachedDetail(currentTargetId, row);
          }
          setAuto(normalizeAutoRow(row));
        } else {
          if (!admin || !visibleData || shouldRevalidate?.() !== false) setAuto(null);
          setError('Vehículo no encontrado.');
        }
      } catch (fetchError) {
        if (!isMounted) {
          return;
        }

        const missing = typeof fetchError === 'object' && fetchError !== null && 'status' in fetchError && fetchError.status === 404;
        if (!visibleData || missing || admin) {
          const message = fetchError instanceof Error ? fetchError.message : '';
          setError(message || 'No se pudo cargar el vehículo.');
          if (!visibleData || (missing && (!admin || shouldRevalidate?.() !== false))) setAuto(null);
        }
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    };

    fetchAuto();

    return () => {
      isMounted = false;
    };
  }, [id, location.state, versionTrigger, observe, reset, resolveInitialAuto, admin, shouldRevalidate]);

  return {
    auto,
    loading,
    error,
    refetch,
  };
}
