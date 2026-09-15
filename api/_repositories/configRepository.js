import { getSql } from '../_lib/db.js';

let cachedConfigMap = null;
let lastCacheTime = 0;
let inFlightConfigPromise = null;
let cacheGeneration = 0;
const CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutos de retención en memoria de la función Serverless

/**
 * Obtiene toda la configuración pública.
 * Utiliza caché en memoria y coalescencia de promesas para evitar llamadas concurrentes a Neon.
 */
export async function getAllConfig() {
  const now = Date.now();
  if (cachedConfigMap && now - lastCacheTime < CACHE_TTL_MS) {
    return { ...cachedConfigMap };
  }

  if (inFlightConfigPromise) {
    return inFlightConfigPromise;
  }

  const generation = cacheGeneration;
  const request = (async () => {
    try {
      const sql = getSql();
      const rows = await sql`SELECT clave, valor FROM configuracion`;
      const config = Object.fromEntries(rows.map((r) => [r.clave, r.valor]));
      // Una lectura anterior a una escritura no puede repoblar la caché.
      if (generation === cacheGeneration) {
        cachedConfigMap = config;
        lastCacheTime = Date.now();
      }
      return { ...config };
    } catch (err) {
      if (cachedConfigMap) return { ...cachedConfigMap };
      throw err;
    }
  })();
  inFlightConfigPromise = request;
  try {
    return await request;
  } finally {
    if (inFlightConfigPromise === request) inFlightConfigPromise = null;
  }
}

/**
 * Obtiene un valor específico de configuración.
 * Aprovecha la caché en memoria para responder en 0ms en lambdas calientes.
 * @param {string} clave 
 * @param {any} fallback 
 */
export async function getConfigValue(clave, fallback = null) {
  const now = Date.now();
  if (cachedConfigMap && now - lastCacheTime < CACHE_TTL_MS) {
    return cachedConfigMap[clave] !== undefined ? cachedConfigMap[clave] : fallback;
  }

  try {
    const all = await getAllConfig();
    return all[clave] !== undefined ? all[clave] : fallback;
  } catch {
    return fallback;
  }
}

/**
 * Actualiza o inserta un valor de configuración e invalida/actualiza la caché en memoria.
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

  cacheGeneration += 1;
  cachedConfigMap = null;
  lastCacheTime = 0;
  inFlightConfigPromise = null;
}
