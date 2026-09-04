import { useEffect, useState } from 'react';
import { normalizeCarPhotos } from '../lib/carImages.js';
import { api } from '../lib/apiClient.js';

function normalizeAutoRow(row) {
  return {
    ...row,
    fotos: normalizeCarPhotos(row.fotos),
  };
}

export function useAutoDetail(id) {
  const [auto, setAuto] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let isMounted = true;

    const fetchAuto = async () => {
      setLoading(true);
      setError('');

      try {
        const normalizedId = Number.isNaN(Number(id)) ? id : Number(id);
        const row = await api.get(`/api/autos/${normalizedId}`);

        if (!isMounted) {
          return;
        }

        setAuto(row ? normalizeAutoRow(row) : null);
      } catch (fetchError) {
        if (!isMounted) {
          return;
        }

        setError(fetchError.message || 'No se pudo cargar el vehículo.');
        setAuto(null);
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
