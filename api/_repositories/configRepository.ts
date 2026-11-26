import { writeAdminOperation, type AdminOperation } from './adminOperationRepository.ts';
import { EXCHANGE_RATE_KEY } from '../../shared/exchangeRate.ts';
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
    const rows = await getSql()`SELECT clave, valor, revision::text AS revision FROM configuracion`;
    const values = Object.fromEntries(rows.map(({ clave, valor }) => [clave, valor]));
    const rate = rows.find(({ clave }) => clave === EXCHANGE_RATE_KEY);
    if (rate?.revision !== undefined) values.usd_to_ars_revision = rate.revision;
    return values;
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

export async function writeExchangeRate(value: number, expected: string | null, operation: AdminOperation) {
  const [row] = await writeAdminOperation(operation, (sql, guard) => sql`
    INSERT INTO configuracion (clave, valor, actualizado_en)
    SELECT ${EXCHANGE_RATE_KEY}, ${String(value)}, now()
    WHERE ${guard} AND (${expected}::text IS NULL OR ${expected}::text = 'missing' OR EXISTS (
      SELECT 1 FROM configuracion WHERE clave = ${EXCHANGE_RATE_KEY}
    ))
    ON CONFLICT (clave) DO UPDATE SET valor = EXCLUDED.valor,
      actualizado_en = CASE WHEN configuracion.valor IS DISTINCT FROM EXCLUDED.valor
        THEN now() ELSE configuracion.actualizado_en END
    WHERE ${expected}::text IS NULL OR configuracion.revision::text = ${expected}
    RETURNING valor AS value, revision::text AS revision
  `);
  inFlightConfigPromise = null;
  return row ? { value: Number(row.value), revision: String(row.revision) } : null;
}
