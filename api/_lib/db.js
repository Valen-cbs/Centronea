import { neon } from '@neondatabase/serverless';

let cachedSql = null;

/**
 * Obtiene la instancia de conexión SQL a Neon.
 * Reutiliza la instancia (cacheada) entre invocaciones de la misma función Serverless.
 */
export function getSql() {
  if (cachedSql) {
    return cachedSql;
  }

  const url = process.env.DATABASE_URL || process.env.VITE_NEON_DATABASE_URL;
  if (!url) {
    throw new Error('DATABASE_URL no configurada');
  }

  cachedSql = neon(url, { disableWarningInBrowsers: true });
  return cachedSql;
}
