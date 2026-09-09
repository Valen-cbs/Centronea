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

  // 1. Hidratación instantánea (0ms) desde state de React Router o caché de sesión del catálogo
  const [auto, setAuto] = useState(() => {
    const stateAuto = location.state?.auto;
    if (stateAuto && String(stateAuto.id) === String(id)) {
      return normalizeAutoRow(stateAuto);
    }
    return findAutoInLocalCache(id);
  });

  // Si ya disponemos de los datos del vehículo (vía state o caché), no bloqueamos con skeleton
  const [loading, setLoading] = useState(() => !auto);
  const [error, setError] = useState('');

  useEffect(() => {
    let isMounted = true;

    const fetchAuto = async () => {
      // Solo mostramos loading completo si aún no tenemos ningún dato previo en memoria
      if (!auto) {
        setLoading(true);
      }
      setError('');

      try {
        const normalizedId = Number.isNaN(Number(id)) ? id : Number(id);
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
        if (!auto) {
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
  }, [id]);

  return {
    auto,
    loading,
    error,
  };
}

