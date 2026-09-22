import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { normalizeAutoRow } from '../lib/carNormalizer.js';
import { api } from '../lib/apiClient.js';
import { readCatalogSnapshot } from '../lib/catalogCache.js';
import { getCachedPhotos } from '../services/catalogService.js';

const detailMemoryCache = new Map();

export function clearAutoDetailCache() {
  detailMemoryCache.clear();
  if (typeof window !== 'undefined') {
    try {
      Object.keys(sessionStorage).forEach((key) => {
        if (key.startsWith('centronea_auto_detail_')) sessionStorage.removeItem(key);
      });
    } catch {}
  }
}

function getCachedDetail(targetId) {
  if (!targetId) return null;
  const strId = String(targetId);
  if (detailMemoryCache.has(strId)) {
    return detailMemoryCache.get(strId);
  }
  try {
    const raw = sessionStorage.getItem(`centronea_auto_detail_${strId}`);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && String(parsed.id) === strId) {
        detailMemoryCache.set(strId, parsed);
        return parsed;
      }
    }
  } catch {}
  return null;
}

function saveCachedDetail(targetId, row) {
  if (!targetId || !row) return;
  const strId = String(targetId);
  detailMemoryCache.set(strId, row);
  try {
    sessionStorage.setItem(`centronea_auto_detail_${strId}`, JSON.stringify(row));
  } catch {}
}

function findAutoInLocalCache(targetId) {
  const snapshot = readCatalogSnapshot();
  const row = snapshot?.data?.find(item => String(item.id) === String(targetId));
  if (row) {
    saveCachedDetail(targetId, row);
    return normalizeAutoRow(row);
  }

  const cached = getCachedDetail(targetId);
  if (cached) return normalizeAutoRow(cached);

  return null;
}

export function useAutoDetail(id) {
  const location = useLocation();

  const resolveInitialAuto = (targetId) => {
    const cachedPhotos = getCachedPhotos(targetId);
    const stateAuto = location.state?.auto;
    if (stateAuto && String(stateAuto.id) === String(targetId)) {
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
      // Solo mostramos skeleton si no disponemos de datos previos para este auto específico
      if (!initialData) {
        setLoading(true);
      }
      setError('');

      try {
        const normalizedId = Number.isNaN(Number(currentTargetId)) ? currentTargetId : Number(currentTargetId);
        const row = await api.get(`/api/autos/${normalizedId}`);

        if (!isMounted) {
          return;
        }

        if (row) {
          saveCachedDetail(currentTargetId, row);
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
  }, [id, location.state]);

  return {
    auto,
    loading,
    error,
  };
}

