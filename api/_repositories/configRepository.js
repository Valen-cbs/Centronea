import { getSql } from '../_lib/db.js';
import { invalidateData } from '../_lib/dataCache.js';

// Sólo se comparten lecturas simultáneas. No se retienen datos entre peticiones:
// una invalidación local no alcanza a otras instancias serverless.
let inFlightConfigPromise = null;
export async function getAllConfig() {
  if (inFlightConfigPromise) return { ...await inFlightConfigPromise };
  const request = (async () => {
    const rows = await getSql()`SELECT clave, valor FROM configuracion`;
    return Object.fromEntries(rows.map(({ clave, valor }) => [clave, valor]));
  })();
  inFlightConfigPromise = request;
  try {
    return { ...await request };
  } finally {
    if (inFlightConfigPromise === request) inFlightConfigPromise = null;
  }
}

export async function getConfigValue(clave, fallback = null) {
  const all = await getAllConfig();
  return all[clave] ?? fallback;
}

export async function updateConfig(clave, valor) {
  await getSql()`
    INSERT INTO configuracion (clave, valor, actualizado_en)
    VALUES (${clave}, ${String(valor)}, now())
    ON CONFLICT (clave) DO UPDATE SET valor = EXCLUDED.valor, actualizado_en = now()
  `;
  inFlightConfigPromise = null;
  await invalidateData('config');
}
