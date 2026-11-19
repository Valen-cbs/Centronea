import { neon } from '@neondatabase/serverless';
import type { NeonQueryFunction } from '@neondatabase/serverless';

let cachedSql: NeonQueryFunction<false, false> | null = null;

/**
 * Obtiene la instancia de conexión SQL a Neon.
 * Reutiliza la instancia (cacheada) entre invocaciones de la misma función Serverless.
 */
export function getSql(): NeonQueryFunction<false, false> {
  if (cachedSql) {
    return cachedSql;
  }

  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error('DATABASE_URL no configurada');
  }

  cachedSql = neon(url);
  return cachedSql;
}
