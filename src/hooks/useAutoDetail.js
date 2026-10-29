import { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { normalizeAutoRow } from '../lib/carNormalizer.js';
import { api } from '../lib/apiClient.js';
import { getAdminSession } from '../lib/adminAuth.js';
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

export { clearAutoDetailCache };

const isPublished = row => row && !row.deleted_at && !row.sold_at && row.estado !== 'Vendido';

function extendPhotoPreview(row, photos) {
  const preview = row.fotos || [];
  if (Array.isArray(photos) && photos.length > preview.length &&
      photos.length === row.fotos_total && preview.every((url, index) => photos[index] === url)) {
    return { ...row, fotos: photos };
  }
  return row;
}

function selectLatestDetail(candidates) {
  const rows = candidates.filter(Boolean);
  const latest = rows.reduce((current, candidate) => {
    if (!current) return candidate;
    if (candidate.revision != null && current.revision == null) return candidate;
    const comparison = compareCatalogVersions(candidate.revision, current.revision);
    return comparison > 0 || (comparison === 0 && !isPublished(candidate)) ? candidate : current;
  }, null);
  if (!isPublished(latest)) return null;
  return rows.reduce((result, candidate) => (
    (candidate.revision ?? null) === (latest.revision ?? null)
      ? extendPhotoPreview(result, candidate.fotos)
      : result
  ), normalizeAutoRow(latest));
}

function latestVersion(versions) {
  return versions.filter(value => value != null).reduce((current, candidate) => (
    current == null || compareCatalogVersions(candidate, current) > 0 ? candidate : current
  ), null);
}

export function useAutoDetail(id) {
  const location = useLocation();

  const resolveInitialAuto = useCallback((targetId) => {
    // Si la sesión de administración está activa, no utilizar snapshots en caché local
    // para garantizar que el formulario de edición siempre cargue los datos más recientes.
    if (getAdminSession()?.token) {
      return null;
    }

    const matchesId = row => row && String(row.id) === String(targetId);
    const snapshotRow = readCatalogSnapshot()?.data?.find(matchesId);
    const stateRow = matchesId(location.state?.auto) ? location.state.auto : null;
    // Leer el detalle completo antes de considerar el snapshot parcial. Resolver
    // el primer frame nunca debe sobrescribir ese detalle en caché con tres fotos.
    const found = selectLatestDetail([stateRow, snapshotRow, getCachedDetail(targetId)]);
    if (!found) return null;
    const args = found.revision == null ? [targetId] : [targetId, found.revision];
    return extendPhotoPreview(found, getCachedPhotos(...args));
  }, [location.state]);

  // 1. Sincronización instantánea (0ms) ante montajes y cambios de id en navegación interna
  const [prevId, setPrevId] = useState(id);
  const [auto, setAuto] = useState(() => resolveInitialAuto(id));
  const [loading, setLoading] = useState(() => !auto);
  const autoRef = useRef(auto);
  autoRef.current = auto;
  const [error, setError] = useState('');
  const [versionTrigger, setVersionTrigger] = useState(0);
  const refetch = useCallback(() => setVersionTrigger(value => value + 1), []);
  const requestKey = `${id}:${getAdminSession()?.token ? 'admin' : 'public'}`;
  const { observe, reset } = useCatalogRevalidation(refetch, requestKey);

  // Escuchar cambios de versión del catálogo para revalidar el detalle automáticamente
  useEffect(() => {
    if (typeof window === 'undefined') return;
    // En sesión de administración (panel y edición de vehículos), no revalidar por cambios
    // globales de versión para no interrumpir formularios que el usuario está editando activamente.
    const handleVersionChange = (event) => {
      if (getAdminSession()?.token) return;
      if (!event.detail?.invalidated && event.detail?.version == null) return;
      reset();
      refetch();
    };
    window.addEventListener(CATALOG_CHANGED_EVENT, handleVersionChange);
    return () => window.removeEventListener(CATALOG_CHANGED_EVENT, handleVersionChange);
  }, [refetch, reset]);

  // Patrón oficial de React: ajuste síncrono durante render si el id cambia
  // Evita mostrar el auto anterior (stale data) y reevalúa caché de sesión de inmediato
  if (prevId !== id) {
    setPrevId(id);
    const cached = resolveInitialAuto(id);
    setAuto(cached);
    setLoading(!cached);
    setError('');
  }

  useEffect(() => {
    let isMounted = true;
    const currentTargetId = id;
    const initialData = resolveInitialAuto(currentTargetId);
    const visibleData = selectLatestDetail([autoRef.current, initialData]);
    if (visibleData) setAuto(visibleData);

    const fetchAuto = async () => {
      // Solo mostramos skeleton/loading si no disponemos de datos previos para este auto específico (ni en estado ni en snapshot inicial)
      if (!visibleData) {
        setLoading(true);
      }
      setError('');

      try {
        const normalizedId = Number.isNaN(Number(currentTargetId)) ? currentTargetId : Number(currentTargetId);
        const isAdmin = Boolean(getAdminSession()?.token);
        const row = isAdmin
          ? await api.get(`/api/autos/${normalizedId}`, {}, { admin: true })
          : await api.get(`/api/autos/${normalizedId}`);

        if (!isMounted) {
          return;
        }

        if (row) {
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
              else if (isPublished(row)) setAuto(normalizeAutoRow(row));
              observe(oldVersion ? row.version : row.revision, oldVersion ? expectedVersion : knownAuto.revision);
              return;
            }
            if (!isPublished(row)) {
              setAuto(null);
              setError('Vehículo no encontrado.');
              return;
            }
            reset();
            saveCachedDetail(currentTargetId, row);
          }
          setAuto(normalizeAutoRow(row));
        } else {
          setAuto(null);
          setError('Vehículo no encontrado.');
        }
      } catch (fetchError) {
        if (!isMounted) {
          return;
        }

        // Si ya teníamos el auto precargado, mantenemos los datos visibles y registramos el error
        if (!visibleData || fetchError.status === 404) {
          setError(fetchError.message || 'No se pudo cargar el vehículo.');
          setAuto(null);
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
  }, [id, location.state, versionTrigger, observe, reset, resolveInitialAuto]);

  return {
    auto,
    loading,
    error,
  };
}
