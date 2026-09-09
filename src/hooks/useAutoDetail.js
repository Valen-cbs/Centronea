import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { normalizeAutoRow } from '../lib/carImages.js';
import { api } from '../lib/apiClient.js';

const STORAGE_CATALOG_CACHE_KEY = 'centronea_default_catalog_cache_v2';

function findAutoInLocalCache(targetId) {
  if (typeof window === 'undefined' || !targetId) return null;
  try {
    const raw = sessionStorage.getItem(STORAGE_CATALOG_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    const list = parsed?.data;
    if (Array.isArray(list)) {
      const found = list.find((item) => String(item.id) === String(targetId));
      return found ? normalizeAutoRow(found) : null;
    }
  } catch {}
  return null;
}

export function useAutoDetail(id) {
  const location = useLocation();

  const resolveInitialAuto = (targetId) => {
    const stateAuto = location.state?.auto;
    if (stateAuto && String(stateAuto.id) === String(targetId)) {
      return normalizeAutoRow(stateAuto);
    }
    return findAutoInLocalCache(targetId);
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
        if (!initialData) {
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

