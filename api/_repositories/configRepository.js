import { getSql } from '../_lib/db.js';

/**
 * Obtiene toda la configuración pública.
 */
export async function getAllConfig() {
  const sql = getSql();
  const rows = await sql`SELECT clave, valor FROM configuracion`;
  return Object.fromEntries(rows.map((r) => [r.clave, r.valor]));
}

/**
 * Obtiene un valor específico de configuración.
 * @param {string} clave 
 * @param {any} fallback 
 */
export async function getConfigValue(clave, fallback = null) {
  const sql = getSql();
  try {
    const rows = await sql`SELECT valor FROM configuracion WHERE clave = ${clave} LIMIT 1`;
    return rows[0] ? rows[0].valor : fallback;
  } catch {
    return fallback;
  }
}

/**
 * Actualiza o inserta un valor de configuración.
 * @param {string} clave 
 * @param {string} valor 
 */
export async function updateConfig(clave, valor) {
  const sql = getSql();
  await sql`
    INSERT INTO configuracion (clave, valor, actualizado_en)
    VALUES (${clave}, ${String(valor)}, now())
    ON CONFLICT (clave) DO UPDATE SET valor = EXCLUDED.valor, actualizado_en = now()
  `;
}
