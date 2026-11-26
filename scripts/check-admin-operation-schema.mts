import { pathToFileURL } from 'node:url';
import { neon } from '@neondatabase/serverless';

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

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  try {
    const databaseUrl = process.env.DATABASE_URL;
    if (!databaseUrl) throw new Error('DATABASE_URL ausente');
    const [state] = await neon(databaseUrl).query(adminOperationSchemaQuery, [], {
      fetchOptions: { signal: AbortSignal.timeout(15_000) },
    });
    if (state?.ready !== true) {
      console.error('El esquema o los permisos de la migración 016 no están disponibles en la base de este despliegue.');
      process.exitCode = 1;
    } else {
      console.info('Esquema y permisos de operaciones administrativas verificados.');
    }
  } catch {
    console.error('No se pudo comprobar la migración 016 con DATABASE_URL.');
    process.exitCode = 1;
  }
}
