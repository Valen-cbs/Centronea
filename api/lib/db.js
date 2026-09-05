import { neon } from '@neondatabase/serverless';

export function getSql() {
  const url = process.env.DATABASE_URL || process.env.VITE_NEON_DATABASE_URL;
  if (!url) throw new Error('DATABASE_URL no configurada');
  return neon(url, { disableWarningInBrowsers: true });
}
