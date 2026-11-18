import { getSql } from '../_lib/db.ts';
import { invalidateData } from '../_lib/dataCache.ts';
import type { ConfigCommand } from '../_schemas/configSchemas.ts';

type ConfigValues = Record<string, string | undefined>;
// Sólo se comparten lecturas simultáneas. No se retienen datos entre peticiones:
// una invalidación local no alcanza a otras instancias serverless.
let inFlightConfigPromise: Promise<ConfigValues> | null = null;
export async function getAllConfig(): Promise<ConfigValues> {
  if (inFlightConfigPromise) return { ...await inFlightConfigPromise };
  const request: Promise<ConfigValues> = (async () => {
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

export async function getConfigValue(clave: string, fallback: string | null = null): Promise<string | null> {
  const all = await getAllConfig();
  return all[clave] ?? fallback;
}

// Se consulta después del COMMIT administrativo; no comparte una lectura que
// pudo comenzar antes de la mutación. El incremento lo realiza el trigger SQL.
export async function getCatalogRevision(): Promise<string> {
  const rows = await getSql()`
    SELECT COALESCE((SELECT valor FROM configuracion WHERE clave = 'catalog_version'), '0') AS version
  `;
  return rows[0]?.version ?? '0';
}

export async function updateConfig(clave: ConfigCommand['clave'], valor: ConfigCommand['valor']) {
  await getSql()`
    INSERT INTO configuracion (clave, valor, actualizado_en)
    VALUES (${clave}, ${String(valor)}, now())
    ON CONFLICT (clave) DO UPDATE SET valor = EXCLUDED.valor, actualizado_en = now()
  `;
  inFlightConfigPromise = null;
  invalidateData('config');
}
