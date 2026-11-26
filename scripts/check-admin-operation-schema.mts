import { pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';
import { neon } from '@neondatabase/serverless';
import type { Client } from '@neondatabase/serverless';
import { migrateAdminOperations } from './migrate.mts';

export const adminOperationSchemaQuery = `
  WITH relations AS (
    SELECT to_regclass('autos') AS vehicles, to_regclass('configuracion') AS config,
      to_regclass('admin_operation_receipts') AS receipts
  )
  SELECT (
    EXISTS (SELECT 1 FROM pg_attribute WHERE attrelid = vehicles
      AND attname = 'edit_revision' AND NOT attisdropped)
    AND EXISTS (SELECT 1 FROM pg_attribute WHERE attrelid = config
      AND attname = 'revision' AND NOT attisdropped)
    AND (SELECT count(*) = 5 FROM pg_attribute
      WHERE attrelid = receipts AND NOT attisdropped
        AND attname IN ('id', 'fingerprint', 'result', 'catalog_version', 'committed_at'))
    AND has_table_privilege(receipts, 'SELECT')
    AND has_table_privilege(receipts, 'INSERT')
    AND has_table_privilege(receipts, 'UPDATE')
    AND EXISTS (SELECT 1 FROM pg_trigger WHERE tgrelid = vehicles
      AND tgname = 'trg_autos_edit_revision' AND tgenabled IN ('O', 'A'))
    AND EXISTS (SELECT 1 FROM pg_trigger WHERE tgrelid = config
      AND tgname = 'trg_config_edit_revision' AND tgenabled IN ('O', 'A'))
  ) AS ready FROM relations
`;

async function checkSchema(databaseUrl: string) {
  try {
    const [state] = await neon(databaseUrl).query(adminOperationSchemaQuery, [], {
      fetchOptions: { signal: AbortSignal.timeout(15_000) },
    });
    return state?.ready === true;
  } catch {
    throw new Error('No se pudo comprobar la migración 016 con DATABASE_URL.');
  }
}

async function prepareProductionSchema(databaseUrl: string) {
  const { Client: PgClient } = createRequire(import.meta.url)('pg') as { Client: typeof Client };
  const client = new PgClient({ connectionString: databaseUrl, connectionTimeoutMillis: 10_000 });
  try {
    await client.connect();
  } catch {
    throw new Error('No se pudo abrir la conexión PostgreSQL para la migración 016. El esquema no se modificó.');
  }
  try {
    const applied = await migrateAdminOperations(client, async () => {
      const { rows: [state] } = await client.query<{ ready: boolean }>(adminOperationSchemaQuery);
      return state?.ready === true;
    });
    for (const name of applied) console.info(`Migración aplicada en producción: ${name}`);
  } finally {
    await client.end();
  }
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  try {
    const databaseUrl = process.env.DATABASE_URL;
    if (!databaseUrl) throw new Error('DATABASE_URL no está configurada en este despliegue.');
    let ready = await checkSchema(databaseUrl);
    if (!ready && process.env.VERCEL_ENV === 'production' && process.argv.includes('--prepare-production')) {
      await prepareProductionSchema(databaseUrl);
      ready = await checkSchema(databaseUrl);
    }
    if (!ready) throw new Error('El esquema o los permisos de la migración 016 no están disponibles en la base de este despliegue.');
    console.info('Esquema y permisos de operaciones administrativas verificados.');
  } catch (error) {
    if (error instanceof Error && !('code' in error)) console.error(error.message);
    else console.error('PostgreSQL rechazó la preparación de la migración 016.');
    process.exitCode = 1;
  }
}
