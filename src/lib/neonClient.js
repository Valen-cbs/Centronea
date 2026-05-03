import { neon } from '@neondatabase/serverless';

const databaseUrl = import.meta.env.VITE_NEON_DATABASE_URL;

export const neonConfigError = databaseUrl
  ? ''
  : 'Falta configurar VITE_NEON_DATABASE_URL en el entorno de build.';

export const sql = databaseUrl
  ? neon(databaseUrl, { disableWarningInBrowsers: true })
  : null;
