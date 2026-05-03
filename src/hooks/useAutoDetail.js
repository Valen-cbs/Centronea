import { useEffect, useState } from 'react';
import { neonConfigError, sql } from '../lib/neonClient.js';

function normalizePhotos(fotos) {
  if (!fotos) {
    return [];
  }

  if (Array.isArray(fotos)) {
    return fotos;
  }

  if (typeof fotos === 'string') {
    try {
      const parsedPhotos = JSON.parse(fotos);
      return Array.isArray(parsedPhotos) ? parsedPhotos : [];
    } catch {
      return fotos ? [fotos] : [];
    }
  }

  return [];
}

function normalizeAutoRow(row) {
  return {
    ...row,
    fotos: normalizePhotos(row.fotos),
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

      if (neonConfigError || !sql) {
        if (!isMounted) return;
        setError(neonConfigError || 'No se pudo inicializar Neon.');
        setAuto(null);
        setLoading(false);
        return;
      }

      try {
        const normalizedId = Number.isNaN(Number(id)) ? id : Number(id);
        const rows = await sql`
          SELECT
            id,
            marca,
            modelo,
            anio,
            kilometros,
            precio,
            precio_ars,
            descripcion,
            estado,
            fotos
          FROM autos
          WHERE id = ${normalizedId}
          LIMIT 1
        `;

        if (!isMounted) {
          return;
        }

        setAuto(rows[0] ? normalizeAutoRow(rows[0]) : null);
      } catch (fetchError) {
        if (!isMounted) {
          return;
        }

        setError(fetchError.message || 'No se pudo cargar el vehiculo.');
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
