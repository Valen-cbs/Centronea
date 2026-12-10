import { pathToFileURL } from 'node:url';
import { neon, NeonDbError } from '@neondatabase/serverless';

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
    AND has_table_privilege(receipts, 'DELETE')
    AND EXISTS (SELECT 1 FROM pg_trigger WHERE tgrelid = vehicles
      AND tgname = 'trg_autos_edit_revision' AND tgenabled IN ('O', 'A'))
    AND EXISTS (SELECT 1 FROM pg_trigger WHERE tgrelid = config
      AND tgname = 'trg_config_edit_revision' AND tgenabled IN ('O', 'A'))
  ) AS ready FROM relations
`;

function explainDatabaseError(error: unknown) {
  if (!(error instanceof NeonDbError)) return 'configuración de conexión o respuesta inesperada';
  if (error.sourceError) return error.sourceError.name === 'TimeoutError' ? 'tiempo de espera agotado' : 'fallo de transporte';
  const status = /^Server error \(HTTP status (\d{3})\):/.exec(error.message)?.[1];
  if (status) return `HTTP ${status}`;
  // Reportar indicadores del proveedor sin imprimir su mensaje, que puede incluir detalles de conexión.
  const reason = /project.*(disabled|suspended|not found)|endpoint.*(disabled|suspended|not found)/i.test(error.message)
    ? 'proyecto o endpoint de Neon inactivo o inexistente'
    : /password authentication failed/i.test(error.message)
      ? 'autenticación rechazada'
      : 'consulta rechazada por Neon';
  return /^[0-9A-Z]{5}$/.test(error.code ?? '') ? `${reason}, SQLSTATE ${error.code}` : reason;
}

async function checkSchema(databaseUrl: string) {
  try {
    const [state] = await neon(databaseUrl).query(adminOperationSchemaQuery, [], {
      fetchOptions: { signal: AbortSignal.timeout(15_000) },
    });
    return state?.ready === true;
  } catch (error) {
    const environment = process.env.VERCEL_ENV === 'preview' ? 'Preview' : 'este entorno';
    throw new Error(`Falló la comprobación de Neon con DATABASE_URL de ${environment} (${explainDatabaseError(error)}).`);
  }
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  try {
    const databaseUrl = process.env.DATABASE_URL;
    if (!databaseUrl) throw new Error('DATABASE_URL no está configurada en este despliegue.');
    if (!await checkSchema(databaseUrl)) throw new Error('El esquema o los permisos de las migraciones 016 y 017 no están disponibles en la base de este despliegue.');
    console.info('Esquema y permisos de operaciones administrativas verificados.');
  } catch (error) {
    console.error(error instanceof Error ? error.message : 'No se pudo verificar el esquema administrativo.');
    process.exitCode = 1;
  }
}
