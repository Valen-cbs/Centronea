import { createHash } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { config } from 'dotenv';
import type { Client } from '@neondatabase/serverless';

const migrationsDir = new URL('../migrations/', import.meta.url);
const legacyLastMigration = '014_ai_provider_policy.sql';
const adminOperationMigration = '016_admin_operations.sql';

const legacyColumns = {
  autos: ['id', 'marca', 'modelo', 'anio', 'precio', 'precio_ars', 'descripcion', 'estado', 'fotos',
    'fecha_agregacion', 'kilometros', 'updated_at', 'deleted_at', 'color', 'combustible', 'transmision',
    'ubicacion', 'tipo_vehiculo', 'financiacion_detalle', 'sold_at', 'financiacion_foto_url',
    'propietario', 'propietario_entidad', 'fotos_historial'],
  configuracion: ['clave', 'valor', 'actualizado_en'],
  media_cleanup_jobs: ['id', 'urls', 'attempts', 'last_error', 'created_at', 'next_attempt_at', 'processed_at'],
  chat_logs: ['id', 'ip_usuario', 'session_id', 'mensaje_usuario', 'respuesta_ia', 'modelo_usado', 'flag_riesgo', 'metadata', 'creado_en'],
  flyer_analysis_jobs: ['id', 'auto_id', 'status', 'attempts', 'last_error', 'created_at', 'processed_at', 'candidate_urls', 'checked_urls'],
  ai_model_policy: ['singleton', 'revision', 'policy', 'previous_policy'],
  ai_usage_events: ['id', 'created_at', 'workflow', 'provider', 'model', 'attempt', 'outcome', 'status_code',
    'duration_ms', 'first_ms', 'input_tokens', 'output_tokens', 'cached_tokens', 'reasoning_tokens', 'audio_seconds'],
  ai_usage_daily: ['day', 'workflow', 'provider', 'model', 'outcome', 'status_code', 'attempts', 'failures',
    'fallbacks', 'measured', 'input_tokens', 'output_tokens', 'audio_seconds', 'avg_ms', 'avg_first_ms'],
  ai_catalog_reports: ['day', 'started_at', 'payload'],
};
const legacyTriggers = {
  'autos.trg_autos_before_delete': 'trg_autos_soft_delete',
  'autos.trg_autos_after_delete_cleanup': 'trg_autos_hard_delete_media_cleanup',
  'autos.trg_autos_flyer_analysis': 'trg_autos_enqueue_flyer_analysis',
  'autos.trg_autos_financing_photo': 'trg_autos_financing_photo',
  'autos.trg_autos_catalog_revision': 'trg_autos_catalog_revision',
  'configuracion.trg_rate_catalog_revision': 'trg_rate_catalog_revision',
  'configuracion.trg_catalog_revision_guard': 'trg_catalog_revision_guard',
};

type MigrationConnection = Pick<Client, 'query'>;
type MigrationRecord = { name: string; checksum: string };

async function readMigrations(directory: URL) {
  const names = (await readdir(directory)).filter(name => /^\d+_.+\.sql$/.test(name)).sort();
  if (!names.length) throw new Error('No se encontraron migraciones SQL.');
  return Promise.all(names.map(async name => {
    const source = (await readFile(new URL(name, directory), 'utf8')).replaceAll('\r\n', '\n');
    return { name, source, checksum: createHash('sha256').update(source).digest('hex') };
  }));
}

async function verifyLegacySchema(client: MigrationConnection) {
  const { rows: columns } = await client.query<{ table_name: string; column_name: string; is_nullable: string }>(
    'SELECT table_name, column_name, is_nullable FROM information_schema.columns WHERE table_schema = current_schema()',
  );
  const actualColumns = new Map(columns.map(column => [`${column.table_name}.${column.column_name}`, column.is_nullable]));
  const missing = Object.entries(legacyColumns).flatMap(([table, names]) =>
    names.map(name => `${table}.${name}`).filter(column => !actualColumns.has(column)));
  for (const required of ['autos.kilometros', 'autos.tipo_vehiculo', 'autos.fotos_historial', 'flyer_analysis_jobs.checked_urls']) {
    if (actualColumns.get(required) !== 'NO') missing.push(`${required} NOT NULL`);
  }

  const { rows: triggers } = await client.query<{ id: string; name: string; source: string }>(`
    SELECT c.relname || '.' || t.tgname AS id, p.proname AS name, p.prosrc AS source
    FROM pg_trigger t JOIN pg_class c ON c.oid = t.tgrelid JOIN pg_proc p ON p.oid = t.tgfoid
    WHERE NOT t.tgisinternal AND t.tgenabled IN ('O', 'A')
      AND c.relnamespace = current_schema()::regnamespace AND p.pronamespace = c.relnamespace
  `);
  const activeTriggers = new Map(triggers.map(trigger => [trigger.id, trigger]));
  for (const [id, name] of Object.entries(legacyTriggers)) {
    if (activeTriggers.get(id)?.name !== name) missing.push(id);
  }
  const cleanup = activeTriggers.get('autos.trg_autos_after_delete_cleanup')?.source;
  if (!cleanup?.includes('auto_photo_urls(OLD.fotos, OLD.fotos_historial)') || !cleanup.includes("'49 hours'")) {
    missing.push('limpieza de fotos diferida de la migración 013');
  }
  const flyer = activeTriggers.get('autos.trg_autos_flyer_analysis')?.source;
  if (!flyer?.includes('checked_urls') || !flyer.includes('financiacion_foto_url')) {
    missing.push('seguimiento de candidatas de la migración 010');
  }
  const { rows: [functions] } = await client.query<{ photos: boolean; revision: boolean }>(`
    SELECT to_regprocedure(format('%I.auto_photo_urls(text[],jsonb)', current_schema())) IS NOT NULL AS photos,
      to_regprocedure(format('%I.bump_catalog_revision()', current_schema())) IS NOT NULL AS revision
  `);
  if (!functions?.photos) missing.push('auto_photo_urls(text[],jsonb)');
  if (!functions?.revision) missing.push('bump_catalog_revision()');
  if (missing.length) {
    throw new Error(`El esquema existente no coincide con la migración 014. Revisá: ${missing.join(', ')}.`);
  }
}

async function inMigrationTransaction<Result>(client: MigrationConnection, run: () => Promise<Result>, deployment = false) {
  await client.query('BEGIN');
  try {
    if (deployment) await client.query("SET LOCAL lock_timeout = '3s'; SET LOCAL statement_timeout = '15s'");
    await client.query("SELECT pg_advisory_xact_lock(hashtext('centronea:migrations'), hashtext(current_schema()))");
    const result = await run();
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  }
}

async function ensureMigrationHistory(client: MigrationConnection) {
  await client.query(`
    CREATE TABLE IF NOT EXISTS centronea_schema_migrations (
      name text PRIMARY KEY, checksum text NOT NULL, applied_at timestamptz NOT NULL DEFAULT now()
    )
  `);
}

async function readMigrationHistory(client: MigrationConnection, migrations: MigrationRecord[]) {
  const { rows } = await client.query<MigrationRecord>('SELECT name, checksum FROM centronea_schema_migrations ORDER BY name');
  for (const [index, entry] of rows.entries()) {
    const expected = migrations[index];
    if (expected?.name !== entry.name || expected.checksum !== entry.checksum) {
      throw new Error(`El historial registrado no coincide con ${entry.name}. Revisá las migraciones versionadas.`);
    }
  }
  return rows;
}

async function recordVerifiedBaseline(client: MigrationConnection, migrations: MigrationRecord[]) {
  const last = migrations.findIndex(migration => migration.name === legacyLastMigration);
  if (last === -1) throw new Error('Falta el historial de migraciones hasta la versión 014.');
  await verifyLegacySchema(client);
  const history = migrations.slice(0, last + 1);
  await client.query(`
    INSERT INTO centronea_schema_migrations (name, checksum)
    SELECT * FROM unnest($1::text[], $2::text[])
  `, [history.map(row => row.name), history.map(row => row.checksum)]);
  return history;
}

async function applyMigration(client: MigrationConnection, migration: MigrationRecord & { source: string }) {
  try {
    await client.query(migration.source);
    await client.query('INSERT INTO centronea_schema_migrations (name, checksum) VALUES ($1, $2)',
      [migration.name, migration.checksum]);
  } catch (error) {
    throw new Error(`No se pudo aplicar ${migration.name}.`, { cause: error });
  }
}

export async function migrateAdminOperations(client: MigrationConnection, verifyReady: () => Promise<boolean>) {
  const migrations = await readMigrations(migrationsDir);
  const first = migrations.findIndex(migration => migration.name === legacyLastMigration) + 1;
  const last = migrations.findIndex(migration => migration.name === adminOperationMigration);
  if (first === 0 || last < first) throw new Error('Faltan las migraciones versionadas de operaciones administrativas.');

  return inMigrationTransaction(client, async () => {
    // Comprobar nuevamente tras tomar el mismo bloqueo que usa la CLI de migraciones.
    if (await verifyReady()) return [];
    const { rows: [state] } = await client.query<{ owner: boolean }>(`
      SELECT count(*) = 3 AND bool_and(pg_has_role(relowner, 'USAGE'))
        AND has_schema_privilege(current_schema(), 'CREATE') AS owner
      FROM pg_class WHERE relnamespace = current_schema()::regnamespace
        AND relkind IN ('r', 'p') AND relname IN ('autos', 'configuracion', 'media_cleanup_jobs')
    `);
    if (!state?.owner) throw new Error('Aplicá la migración 016 con el propietario del esquema de producción y verificá los permisos de DATABASE_URL.');

    await ensureMigrationHistory(client);
    const recorded = await readMigrationHistory(client, migrations);
    const history = recorded.length ? recorded : await recordVerifiedBaseline(client, migrations);
    if (history.length < first) throw new Error('El esquema de producción debe estar verificado hasta la migración 014.');
    const pending = migrations.slice(history.length, last + 1);
    for (const migration of pending) await applyMigration(client, migration);
    if (!await verifyReady()) throw new Error('El esquema o los permisos de la migración 016 siguen incompletos. Revisá el historial y el rol de producción.');
    return pending.map(migration => migration.name);
  }, true);
}

/** Recibe una conexión reservada durante toda la ejecución. */
export async function migrate(client: MigrationConnection, { directory = migrationsDir, baseline = false } = {}) {
  const migrations = await readMigrations(directory);
  const recorded = await inMigrationTransaction(client, async () => {
    await ensureMigrationHistory(client);
    const { rows: [state] } = await client.query<{ tracked: boolean; legacy: boolean }>(`
      SELECT EXISTS (SELECT 1 FROM centronea_schema_migrations) AS tracked,
        EXISTS (
          SELECT 1 FROM pg_class
          WHERE relnamespace = current_schema()::regnamespace
            AND relname IN ('media_cleanup_jobs', 'chat_logs', 'flyer_analysis_jobs', 'ai_model_policy')
        ) AS legacy
    `);
    if (!baseline) {
      if (!state.tracked && state.legacy) {
        throw new Error('La base ya tiene migraciones sin registro. Verificá la instalación con npm run migrate -- --baseline.');
      }
      return [];
    }

    if (state.tracked) throw new Error('Esta base ya tiene un registro de migraciones.');
    return (await recordVerifiedBaseline(client, migrations)).map(row => row.name);
  });
  if (baseline) return recorded;

  const applied: string[] = [];
  for (;;) {
    const next = await inMigrationTransaction(client, async () => {
      const history = await readMigrationHistory(client, migrations);
      const pending = migrations[history.length];
      if (!pending) return null;
      await applyMigration(client, pending);
      return pending.name;
    });
    if (next === null) return applied;
    applied.push(next);
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  config({ quiet: true });
  const args = process.argv.slice(2);
  if (args.length && (args.length !== 1 || args[0] !== '--baseline')) {
    throw new Error('Uso: npm run migrate [-- --baseline]');
  }
  const connectionString = process.env.MIGRATION_DATABASE_URL || process.env.DATABASE_URL;
  if (!connectionString) throw new Error('Configurá MIGRATION_DATABASE_URL con la conexión del propietario del esquema.');
  const { Client: PgClient } = createRequire(import.meta.url)('pg') as { Client: typeof Client };
  const client = new PgClient({ connectionString });
  await client.connect();
  try {
    const baseline = args[0] === '--baseline';
    const names = await migrate(client, { baseline });
    if (baseline) console.log(`Historial verificado y registrado hasta ${names.at(-1)}.`);
    else if (names.length) for (const name of names) console.log(`Migración aplicada: ${name}`);
    else console.log('El esquema está al día.');
  } finally {
    await client.end();
  }
}
