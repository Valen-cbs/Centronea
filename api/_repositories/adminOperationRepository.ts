import { getSql } from '../_lib/db.ts';
import { HttpError } from '../_lib/httpError.ts';

type Sql = ReturnType<typeof getSql>;
type Statement = ReturnType<Sql>;
export interface AdminOperation {
  id: string;
  fingerprint: string;
  version?: string;
  replayed?: boolean;
  trashDate?: string;
}

export function writeAdminOperation(
  operation: AdminOperation | undefined,
  build: (sql: Sql, guard: unknown) => Statement,
  hasCtes = false,
): PromiseLike<Awaited<Statement>> {
  const sql = getSql();
  if (!operation) return build(sql, true);
  const guard = sql`NOT EXISTS (SELECT 1 FROM admin_operation_receipts WHERE id = ${operation.id})`;
  const statement = build(sql, guard);
  const save = sql`
    , recorded AS (
      INSERT INTO admin_operation_receipts (id, fingerprint, result)
      SELECT ${operation.id}, ${operation.fingerprint}, jsonb_agg(to_jsonb(result))
      FROM result HAVING count(*) > 0
      RETURNING id
    )
    SELECT id FROM recorded
  `;
  const write = hasCtes
    ? sql`${statement}${save}`
    : sql`WITH result AS (${statement})${save}`;

  return sql.transaction([
    // A replay must take its snapshot after the prior writer releases the lock.
    sql`SELECT pg_advisory_xact_lock(hashtextextended(${operation.id}, 0))`,
    write,
    sql`
      WITH finalized AS (
        UPDATE admin_operation_receipts SET catalog_version =
          COALESCE((SELECT valor FROM configuracion WHERE clave = 'catalog_version'), '0')
        WHERE id = ${operation.id} AND catalog_version IS NULL
        RETURNING fingerprint, result, catalog_version
      )
      SELECT *, false AS replayed FROM finalized
      UNION ALL
      SELECT fingerprint, result, catalog_version, true AS replayed FROM admin_operation_receipts
      WHERE id = ${operation.id} AND NOT EXISTS (SELECT 1 FROM finalized)
    `,
  ], { isolationLevel: 'ReadCommitted' }).then(([, , [receipt]]) => {
    if (!receipt) return [];
    if (receipt.fingerprint !== operation.fingerprint) {
      throw new HttpError(409, 'El identificador ya corresponde a otra operación.');
    }
    operation.version = receipt.catalog_version;
    operation.replayed = receipt.replayed;
    return receipt.result;
  });
}
