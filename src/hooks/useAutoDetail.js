import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { normalizeAutoRow } from '../lib/carNormalizer.js';
import { api } from '../lib/apiClient.js';
import { getAdminSession } from '../lib/adminAuth.js';
import {
  readCatalogSnapshot,
  getCachedDetail,
  saveCachedDetail,
  clearAutoDetailCache,
} from '../lib/catalogCache.js';
import { getCachedPhotos } from '../services/catalogService.js';

export { clearAutoDetailCache };

const isPublished = row => row && !row.deleted_at && !row.sold_at && row.estado !== 'Vendido';

function findAutoInLocalCache(targetId) {
  const snapshot = readCatalogSnapshot();
  const row = snapshot?.data?.find(item => String(item.id) === String(targetId));
  if (isPublished(row)) {
    saveCachedDetail(targetId, row);
    return normalizeAutoRow(row);
  }

  const cached = getCachedDetail(targetId);
  if (isPublished(cached)) return normalizeAutoRow(cached);

  return null;
}

export function useAutoDetail(id) {
  const location = useLocation();

  const resolveInitialAuto = (targetId) => {
    // Si la sesión de administración está activa, no utilizar snapshots en caché local
    // para garantizar que el formulario de edición siempre cargue los datos más recientes.
    if (getAdminSession()?.token) {
      return null;
    }

    const cachedPhotos = getCachedPhotos(targetId);
    const stateAuto = location.state?.auto;
    if (stateAuto && String(stateAuto.id) === String(targetId)) {
      if (!isPublished(stateAuto)) return null;
      const normalized = normalizeAutoRow(stateAuto);
      if (cachedPhotos && Array.isArray(cachedPhotos) && cachedPhotos.length > (normalized.fotos?.length || 0)) {
        normalized.fotos = cachedPhotos;
      }
      saveCachedDetail(targetId, normalized);
      return normalized;
    }
    const found = findAutoInLocalCache(targetId);
    if (found) {
      if (cachedPhotos && Array.isArray(cachedPhotos) && cachedPhotos.length > (found.fotos?.length || 0)) {
        found.fotos = cachedPhotos;
      }
      return found;
    }
    return null;
  };

  // 1. Sincronización instantánea (0ms) ante montajes y cambios de id en navegación interna
  const [prevId, setPrevId] = useState(id);
  const [auto, setAuto] = useState(() => resolveInitialAuto(id));
  const [loading, setLoading] = useState(() => !auto);
  const [error, setError] = useState('');
  const [versionTrigger, setVersionTrigger] = useState(0);

  // Escuchar cambios de versión del catálogo para revalidar el detalle automáticamente
  useEffect(() => {
    if (typeof window === 'undefined') return;
    // En sesión de administración (panel y edición de vehículos), no revalidar por cambios
    // globales de versión para no interrumpir formularios que el usuario está editando activamente.
    if (getAdminSession()?.token) return;

    const handleVersionChange = () => {
      clearAutoDetailCache();
      setVersionTrigger((v) => v + 1);
    };
    window.addEventListener('centronea:catalog-version-changed', handleVersionChange);
    return () => window.removeEventListener('centronea:catalog-version-changed', handleVersionChange);
  }, []);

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

    const fetchAuto = async () => {
      // Solo mostramos skeleton/loading si no disponemos de datos previos para este auto específico (ni en estado ni en snapshot inicial)
      if (!auto && !initialData) {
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
          if (!isAdmin) saveCachedDetail(currentTargetId, row);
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
        if (!initialData || fetchError.status === 404) {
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
  }, [id, location.state, versionTrigger]);

  return {
    auto,
    loading,
    error,
  };
}
