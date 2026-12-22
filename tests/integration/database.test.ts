import { adminOperationSchemaQuery } from '../../scripts/check-admin-operation-schema.mts';
import { neon } from '@neondatabase/serverless';
import { getConfigSetting, updateConfig, writeExchangeRate } from '../../api/_repositories/configRepository.js';
import { randomUUID } from 'node:crypto';
import { mkdtemp, readdir, readFile, rm, rmdir, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import type { Pool, PoolClient } from '@neondatabase/serverless';
import { afterAll, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import type { CatalogPage } from '../../src/types/catalog.js';
import type { CatalogQuery } from '../../api/_repositories/autosRepository.js';

const raw = Symbol('sql.unsafe');
type TestSql = ((parts: TemplateStringsArray, ...values: unknown[]) => Promise<unknown[]>) & {
  unsafe(text: string): { [raw]: string };
};
const runtime = vi.hoisted(() => ({ sql: null as TestSql | null, generate: vi.fn() }));
vi.mock('ai', () => ({ generateText: runtime.generate }));
vi.mock('../../api/_lib/db.js', () => ({ getSql: () => runtime.sql }));
import { scanCarForFinancing, processPendingFlyerJobs } from '../../api/_services/flyerAnalysisService.js';
import { claimFlyerJobs, completeFlyerAnalysis, failFlyerJob, recordNonFinancingPhoto } from '../../api/_repositories/flyerAnalysisRepository.js';
import { assignAutoOwner, createAutoOnce, deleteAuto, emptyTrash, getAgentInventorySnapshot, getAutoById, getAutoPhotoSnapshot, getCarSummariesByIds, getPaginatedCatalog, getReferencedPhotos, getUnassignedAutos, markAutoSold, restoreAuto, restoreAutoPhoto, unmarkAutoSold, updateAuto, updateAutoPhoto } from '../../api/_repositories/autosRepository.js';
import { claimMediaCleanupJobs, enqueueMediaCleanup, markMediaCleanupComplete, markMediaCleanupFailed } from '../../api/_repositories/mediaCleanupRepository.js';
import { pruneChatLogs, saveChatLog } from '../../api/_repositories/chatLogsRepository.js';
import { claimCatalogReport, getCatalogReport, getPolicyRevision, insertAiAttempt, listAiUsage, pruneAiUsage, publishPolicy, restorePolicy, storeCatalogReport } from '../../api/_repositories/aiOperationsRepository.js';
import { defaultAiPolicy } from '../../shared/aiPolicy.js';
import { CHAT_PRESET_CONFIG_KEY, parseChatPresetReplies } from '../../api/_lib/chatPresetReply.js';
import { migrate } from '../../scripts/migrate.mts';
import { pruneAdminOperationReceipts } from '../../api/_repositories/adminOperationRepository.js';
import { assertOperationAge } from '../../api/_lib/adminOperation.js';
import { listLegacyVehiclePhotos, relocateVehiclePhotoReferences } from '../../api/_repositories/photoRelocationRepository.js';
import { relocateLegacyVehiclePhotos } from '../../api/_services/photoRelocationService.js';
import * as storageService from '../../api/_services/storageService.js';

const connectionString = process.env.TEST_DATABASE_URL;
if (!connectionString) throw new Error('TEST_DATABASE_URL es obligatoria para test:database. Usá una base de pruebas.');
const schema = `quality_${randomUUID().replaceAll('-', '')}`;
const restrictedRole = `${schema}_runtime`;
const { Pool: PgPool } = createRequire(import.meta.url)('pg') as { Pool: typeof Pool };
const admin = new PgPool({ connectionString, max: 1 });
const pool = new PgPool({ connectionString, options: `-c search_path=${schema},public`, max: 6 });
const vehicleDefaults = { color: '', combustible: '', transmision: '', ubicacion: 'Resistencia, Chaco', tipo_vehiculo: 'auto', propietario_entidad: null } as const;

function testSql(connection: Pick<Pool, 'query'>): TestSql {
  return Object.assign(async (parts: TemplateStringsArray, ...values: unknown[]) => {
    const parameters: unknown[] = [];
    const query = parts.reduce((text, part, index) => {
      if (!index) return part;
      const value = values[index - 1];
      if (value && typeof value === 'object' && raw in value) return text + value[raw] + part;
      parameters.push(value);
      return `${text}$${parameters.length}${part}`;
    }, '');
    return (await connection.query(query, parameters)).rows;
  }, { unsafe: (text: string) => ({ [raw]: text }) });
}

function transactionalTestSql(connection: PoolClient) {
  const sql = testSql(connection);
  const query = (...args: Parameters<TestSql>) => ({
    then: (...continuations: Parameters<Promise<unknown[]>['then']>) => sql(...args).then(...continuations),
  });
  return Object.assign(query as TestSql, {
    unsafe: sql.unsafe,
    async transaction(statements: PromiseLike<unknown[]>[]) {
      await connection.query('BEGIN');
      try {
        const results = [];
        for (const statement of statements) results.push(await statement);
        await connection.query('COMMIT');
        return results;
      } catch (error) {
        await connection.query('ROLLBACK');
        throw error;
      }
    },
  });
}

beforeAll(async () => {
  await admin.query(`CREATE SCHEMA ${schema}`);
  const connection = await pool.connect();
  try { await migrate(connection); } finally { connection.release(); }
  runtime.sql = testSql(pool);
  const grants = await readFile(new URL('../../docs/security-runtime-role.sql', import.meta.url), 'utf8');
  // Aplicar las mismas concesiones al esquema y al rol desechables de esta suite.
  await pool.query(grants.replaceAll('centronea_runtime', restrictedRole)
    .replaceAll('public.', `${schema}.`).replace('SCHEMA public', `SCHEMA ${schema}`));
});

afterAll(async () => {
  await pool.end();
  try {
    await admin.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`);
    await admin.query(`DROP ROLE IF EXISTS ${restrictedRole}`);
  } finally { await admin.end(); }
});

beforeEach(async () => {
  await pool.query('TRUNCATE autos, admin_operation_receipts, flyer_analysis_jobs, media_cleanup_jobs, configuracion, chat_logs, ai_model_policy, ai_usage_events, ai_catalog_reports RESTART IDENTITY CASCADE');
});

async function inMigrationSchema(run: (connection: PoolClient, name: string) => Promise<void>) {
  const name = `${schema}_${randomUUID().slice(0, 8)}`;
  const connection = await pool.connect();
  try {
    await connection.query(`CREATE SCHEMA ${name}; SET search_path TO ${name}, public`);
    await run(connection, name);
  } finally {
    try {
      await connection.query('RESET search_path');
      await connection.query(`DROP SCHEMA IF EXISTS ${name} CASCADE`);
    } finally { connection.release(); }
  }
}

it('carga las respuestas de CentroAI y preserva los textos editados al repetir la migración', async () => {
  const migration = await readFile(new URL('../../migrations/018_chat_preset_replies.sql', import.meta.url), 'utf8');
  await pool.query(migration);
  const connection = await pool.connect();
  try {
    await connection.query(`SET ROLE ${restrictedRole}`);
    const queryReplies = () => connection.query<{ valor: string }>(
      'SELECT valor FROM configuracion WHERE clave = $1', [CHAT_PRESET_CONFIG_KEY],
    );
    const { rows: [seed] } = await queryReplies();
    const replies = parseChatPresetReplies(seed.valor);
    expect(replies?.vehicleVisit).toContain('(whatsapp:miguel)');
    expect(replies?.financing).toContain('anticipo');
    await connection.query('UPDATE configuracion SET valor = $1 WHERE clave = $2', [
      JSON.stringify({ ...replies, financing: 'Respuesta editada.' }), CHAT_PRESET_CONFIG_KEY,
    ]);
    await connection.query('RESET ROLE');
    await connection.query(migration);
    const { rows: [updated] } = await queryReplies();
    expect(parseChatPresetReplies(updated.valor)?.financing).toBe('Respuesta editada.');
  } finally {
    try { await connection.query('RESET ROLE'); } finally { connection.release(); }
  }
});

it('lee la revisión de la cola de propietarios incluso cuando queda vacía', async () => {
  const { rows: [vehicle] } = await pool.query<{ id: string }>(
    "INSERT INTO autos (marca, modelo, anio, fotos) VALUES ('Ford', 'Ka', 2020, ARRAY['/cover.webp', '/other.webp']) RETURNING id",
  );
  const first = await getUnassignedAutos();
  expect(first.data).toEqual([expect.objectContaining({ id: vehicle.id, fotos: ['/cover.webp'] })]);

  await assignAutoOwner(vehicle.id, { propietario: 'Miguel', propietario_entidad: null });
  const updated = await getUnassignedAutos();
  expect(updated.data).toEqual([]);
  expect(BigInt(updated.version)).toBeGreaterThan(BigInt(first.version));
});

it('registra sólo migraciones confirmadas y reanuda después de una sentencia fallida', async () => {
  const folder = await mkdtemp(join(tmpdir(), 'centronea-migrations-'));
  const directory = pathToFileURL(folder + sep);
  const first = join(folder, '001_first.sql');
  const second = join(folder, '002_second.sql');
  try {
    await writeFile(first, 'CREATE TABLE first_table (value text);');
    await writeFile(second, 'CREATE TABLE second_table (value text); SELECT missing_column FROM second_table;');
    await inMigrationSchema(async connection => {
      await expect(migrate(connection, { directory })).rejects.toThrow('002_second.sql');
      const { rows: [state] } = await connection.query(`SELECT to_regclass('first_table') AS first,
        to_regclass('second_table') AS second,
        (SELECT count(*)::int FROM centronea_schema_migrations) AS recorded`);
      expect(state).toEqual({ first: 'first_table', second: null, recorded: 1 });

      await writeFile(second, "CREATE TABLE second_table (value text); INSERT INTO second_table VALUES ('a;b');");
      expect(await migrate(connection, { directory })).toEqual(['002_second.sql']);
      expect(await migrate(connection, { directory })).toEqual([]);
      expect((await connection.query('SELECT value FROM second_table')).rows).toEqual([{ value: 'a;b' }]);
      await writeFile(first, 'CREATE TABLE first_table (value integer);');
      await expect(migrate(connection, { directory })).rejects.toThrow('historial registrado');
    });
  } finally {
    await Promise.all([rm(first, { force: true }), rm(second, { force: true })]);
    await rmdir(folder);
  }
});

it('verifica el historial de una base previa antes de registrar el baseline y aplicar las migraciones pendientes', async () => {
  await inMigrationSchema(async connection => {
    await migrate(connection);
    await connection.query('DROP TABLE centronea_schema_migrations; ALTER TABLE media_cleanup_jobs DROP COLUMN lease_until');
    await connection.query('DELETE FROM configuracion WHERE clave = $1', [CHAT_PRESET_CONFIG_KEY]);
    await expect(migrate(connection)).rejects.toThrow('--baseline');
    await connection.query('ALTER TABLE autos DISABLE TRIGGER trg_autos_after_delete_cleanup');
    await expect(migrate(connection, { baseline: true })).rejects.toThrow('trg_autos_after_delete_cleanup');
    await connection.query('ALTER TABLE autos ENABLE TRIGGER trg_autos_after_delete_cleanup');
    expect((await migrate(connection, { baseline: true })).at(-1)).toBe('014_ai_provider_policy.sql');
    expect(await migrate(connection)).toEqual([
      '015_reserve_media_cleanup_jobs.sql', '016_admin_operations.sql', '017_admin_receipt_retention.sql', '018_chat_preset_replies.sql',
    ]);
    const { rows: [seed] } = await connection.query<{ valor: string }>(
      'SELECT valor FROM configuracion WHERE clave = $1', [CHAT_PRESET_CONFIG_KEY],
    );
    expect(parseChatPresetReplies(seed?.valor ?? null)).not.toBeNull();
    expect(await migrate(connection)).toEqual([]);
  });
});

it('serializa dos migradores que arrancan sobre el mismo esquema', async () => {
  await inMigrationSchema(async (connection, name) => {
    const other = await pool.connect();
    try {
      await other.query(`SET search_path TO ${name}, public`);
      const applied = (await Promise.all([migrate(connection), migrate(other)])).flat().sort();
      const files = await readdir(new URL('../../migrations/', import.meta.url));
      expect(applied).toEqual(files.filter(name => /^\d+_.+\.sql$/.test(name)).sort());
      expect(await migrate(connection)).toEqual([]);
    } finally {
      try { await other.query('RESET search_path'); } finally { other.release(); }
    }
  });
});

it('reads a stable photo revision across public projections until the ordered URLs change', async () => {
  const id = randomUUID();
  const fields = { ...vehicleDefaults, marca: 'Toyota', modelo: 'Corolla', anio: 2020, kilometros: 100,
    precio: 100, precio_ars: null, descripcion: '', estado: 'Usado' as const, fotos: ['cover', 'interior'] };
  await createAutoOnce(fields, id);
  const original = await getAutoPhotoSnapshot(id);
  expect(original?.photoRevision).toMatch(/^[a-f0-9]{32}$/);
  expect((await getCarSummariesByIds([id])).cars[0]).toMatchObject({ photoRevision: original?.photoRevision });
  expect((await getPaginatedCatalog({})).data[0]).toMatchObject({ photoRevision: original?.photoRevision });

  await pool.query("UPDATE autos SET descripcion = 'Edited', updated_at = now() + interval '1 second' WHERE id = $1", [id]);
  const edited = await getAutoById(id);
  expect(edited?.revision).not.toBe(original?.revision);
  expect(edited?.photoRevision).toBe(original?.photoRevision);

  await pool.query("UPDATE autos SET fotos = ARRAY['interior', 'cover'] WHERE id = $1", [id]);
  expect((await getAutoPhotoSnapshot(id))?.photoRevision).not.toBe(original?.photoRevision);
});

it('retiene recibos históricos y retira los fechados sólo cuando su reenvío ya venció', async () => {
  const legacy = randomUUID();
  const stale = '00000000-0000-7000-8000-000000000001';
  const recent = '00000000-0000-7000-8000-000000000002';
  expect(() => assertOperationAge(stale)).toThrow('El cambio venció');
  expect(() => assertOperationAge(legacy)).not.toThrow();
  await pool.query(`
    INSERT INTO admin_operation_receipts (id, fingerprint, result, committed_at)
    VALUES ($1, 'legacy', '[]', now() - interval '38 days'),
      ($2, 'stale', '[]', now() - interval '38 days'),
      ($3, 'recent', '[]', now() - interval '29 days')
  `, [legacy, stale, recent]);
  const connection = await pool.connect();
  try {
    await connection.query(`SET ROLE ${restrictedRole}`);
    runtime.sql = testSql(connection);
    await pruneAdminOperationReceipts();
    expect((await connection.query('SELECT fingerprint FROM admin_operation_receipts ORDER BY fingerprint')).rows)
      .toEqual([{ fingerprint: 'legacy' }, { fingerprint: 'recent' }]);
  } finally {
    runtime.sql = testSql(pool);
    try { await connection.query('RESET ROLE'); } finally { connection.release(); }
  }
});

it('ejecuta lecturas, escrituras y retención con las concesiones del rol de aplicación', async () => {
  await pool.query("INSERT INTO chat_logs (creado_en) VALUES (now() - interval '31 days')");
  await pool.query(`INSERT INTO ai_usage_events (workflow, provider, model, attempt, outcome, duration_ms, created_at)
    VALUES ('chat', 'google', 'anterior', 1, 'ok', 10, now() - interval '91 days')`);
  const connection = await pool.connect();
  vi.stubEnv('CHAT_AUDIT_RETENTION_DAYS', '30');
  try {
    await connection.query(`SET ROLE ${restrictedRole}`);
    runtime.sql = testSql(connection);
    const fields = { ...vehicleDefaults, marca: 'Toyota', modelo: 'Corolla', anio: 2020, kilometros: 100,
      precio: 100, precio_ars: null, descripcion: '', estado: 'Usado' as const, fotos: ['photo'] };
    const id = randomUUID();
    expect(await createAutoOnce(fields, id)).toBe(id);
    expect((await getAutoById(id, true))?.id).toBe(id);
    await connection.query("INSERT INTO configuracion (clave, valor) VALUES ('usd_to_ars_rate', '1500')");
    expect(await getAgentInventorySnapshot()).toMatchObject({ rate: '1500', cars: [{ id }] });
    expect(await claimFlyerJobs(1)).toHaveLength(1);
    expect(await enqueueMediaCleanup(['old'], 'R2 no disponible')).toBeDefined();
    const [job] = await claimMediaCleanupJobs(1);
    expect(await markMediaCleanupComplete(job)).toBe(true);
    await saveChatLog({ modelUsed: 'actual' });
    await pruneChatLogs();
    await expect(connection.query('SELECT mensaje_usuario FROM chat_logs')).rejects.toMatchObject({ code: '42501' });

    expect(await publishPolicy(0, defaultAiPolicy)).toMatchObject({ revision: 1 });
    expect(await getPolicyRevision()).toMatchObject({ revision: 1 });
    await insertAiAttempt({ workflow: 'chat', provider: 'google', id: 'actual', ms: 10, outcome: 'ok', attempt: 1 });
    expect(await listAiUsage()).toMatchObject([{ model: 'actual' }]);
    await pruneAiUsage();
    const claim = await claimCatalogReport();
    if (!claim) throw new Error('Debe reservar un informe de catálogo');
    const report = { createdAt: new Date().toISOString(), items: [], source: 'rules' as const };
    await storeCatalogReport(claim, report);
    expect(await getCatalogReport()).toEqual(report);
  } finally {
    runtime.sql = testSql(pool);
    vi.unstubAllEnvs();
    try { await connection.query('RESET ROLE'); } finally { connection.release(); }
  }
  expect((await pool.query('SELECT modelo_usado FROM chat_logs')).rows).toEqual([{ modelo_usado: 'actual' }]);
  expect((await pool.query('SELECT model FROM ai_usage_events')).rows).toEqual([{ model: 'actual' }]);
});

it('publica y restaura políticas en Neon sin pisar una edición concurrente', async () => {
  expect((await getPolicyRevision()).revision).toBe(0);
  const edited = { ...defaultAiPolicy, weeklyCatalog: true };
  const versions = await Promise.all([publishPolicy(0, edited), publishPolicy(0, edited)]);
  expect(versions.filter(Boolean)).toHaveLength(1);
  expect((await getPolicyRevision()).policy.weeklyCatalog).toBe(true);
  expect(await restorePolicy(0)).toBeNull();
  expect(await restorePolicy(1)).toMatchObject({ revision: 2, policy: { weeklyCatalog: false } });
});

it('distingue consumo desconocido, fallos y respaldos en la vista SQL', async () => {
  const base = { workflow: 'chat', provider: 'google', id: 'gemini', ms: 50 } as const;
  await insertAiAttempt({ ...base, outcome: 'error', attempt: 1, status: 429 });
  await insertAiAttempt({ ...base, outcome: 'ok', attempt: 2, input: 30, output: 10, firstMs: 15 });
  const rows = await listAiUsage();
  expect(rows.find(row => row.outcome === 'error')).toMatchObject({ status_code: 429, measured: 0, input_tokens: null });
  expect(rows.find(row => row.outcome === 'ok')).toMatchObject({ fallbacks: 1, input_tokens: 30, avg_first_ms: 15 });
});

it('permite una revisión de catálogo diaria y reutiliza el resultado guardado', async () => {
  const claims = (await Promise.all([claimCatalogReport(), claimCatalogReport()])).filter(claim => claim !== undefined);
  expect(claims).toHaveLength(1);
  const report = { createdAt: new Date().toISOString(), items: [], source: 'rules' as const };
  await storeCatalogReport(claims[0], report);
  expect(await getCatalogReport()).toEqual(report);
  expect(await claimCatalogReport()).toBeUndefined();
});

async function createCar(photos = ['old-photo']) {
  return (await pool.query<{ id: string }>('INSERT INTO autos (marca, modelo, anio, fotos) VALUES ($1,$2,2020,$3) RETURNING id', ['Toyota', 'Corolla', photos])).rows[0].id;
}

it('reubica fotos e historial sin perder financiación y difiere el retiro de las URLs anteriores', async () => {
  const cover = 'https://photos.example/autos/uploads/foto-00000000-0000-4000-8000-000000000001-full.webp';
  const previous = cover.replace('000000000001', '000000000002');
  const second = 'https://other.example/photo.webp';
  const savedAt = '2026-11-15T12:00:00.000Z';
  const id = await createCar([cover, second]);
  await pool.query('UPDATE autos SET fotos_historial = $2, financiacion_detalle = $3, financiacion_foto_url = $4 WHERE id = $1',
    [id, { [cover]: [{ url: previous, savedAt }] }, 'Cuotas vigentes', cover]);
  await pool.query("UPDATE flyer_analysis_jobs SET status = 'completed', processed_at = now(), checked_urls = $2 WHERE auto_id = $1",
    [id, [cover, second]]);
  const [before] = await listLegacyVehiclePhotos();
  const moved = cover.replace('/uploads/', `/${id}/`);
  const movedPrevious = previous.replace('/uploads/', `/${id}/`);
  const after = {
    fotos: [moved, second],
    fotos_historial: { [moved]: [{ url: movedPrevious, savedAt }] },
    financiacion_foto_url: moved,
  };
  const replacements = new Map([[cover, moved], [previous, movedPrevious]]);
  const connection = await pool.connect();
  const copy = vi.spyOn(storageService, 'copyStoredPhotoPair').mockResolvedValue(undefined);
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
  vi.stubEnv('R2_PUBLIC_URL', 'https://photos.example');
  vi.stubEnv('R2_LEGACY_PUBLIC_URLS', '');
  try {
    await connection.query(`SET ROLE ${restrictedRole}`);
    runtime.sql = transactionalTestSql(connection);
    copy.mockRejectedValue(new Error('No se pudo copiar la miniatura.'));
    expect(await relocateLegacyVehiclePhotos()).toMatchObject({ movedIds: [], failures: 2 });
    expect(await getAutoById(id, true)).toMatchObject({ fotos: [cover, second] });
    expect((await connection.query('SELECT count(*)::int AS count FROM media_cleanup_jobs')).rows).toEqual([{ count: 0 }]);
    copy.mockReset().mockResolvedValue(undefined);
    expect(await relocateLegacyVehiclePhotos()).toMatchObject({ movedIds: [id], failures: 0 });
    expect(copy.mock.calls.map(([source, target]) => [source, target])).toEqual(
      [...replacements].map(pair => pair.map(url => new URL(url).pathname.slice(1))),
    );
    expect(await relocateVehiclePhotoReferences(before, after, replacements, AbortSignal.timeout(5000))).toBe(false);
  } finally {
    copy.mockRestore();
    warn.mockRestore();
    vi.unstubAllEnvs();
    runtime.sql = testSql(pool);
    try { await connection.query('RESET ROLE'); } finally { connection.release(); }
  }
  expect(await getAutoById(id, true)).toMatchObject({
    fotos: after.fotos, fotos_historial: after.fotos_historial, financiacion_detalle: 'Cuotas vigentes',
  });
  expect((await pool.query('SELECT financiacion_foto_url FROM autos WHERE id = $1', [id])).rows).toEqual([{ financiacion_foto_url: moved }]);
  expect(await listLegacyVehiclePhotos()).toEqual([]);
  const jobs = await pool.query('SELECT status, checked_urls FROM flyer_analysis_jobs WHERE auto_id = $1 ORDER BY id DESC LIMIT 1', [id]);
  expect(jobs.rows).toEqual([{ status: 'completed', checked_urls: [moved, second] }]);
  const cleanup = await pool.query("SELECT urls, next_attempt_at > now() + interval '48 hours' AS deferred FROM media_cleanup_jobs");
  expect(cleanup.rows).toEqual([{ urls: [cover, previous], deferred: true }]);
  expect(await claimMediaCleanupJobs(10)).toEqual([]);
});

it('acepta una sola edición concurrente con la revisión de origen y difiere el borrado de sus fotos', async () => {
  const id = await createCar();
  const revision = (await getAutoById(id, true))?.revision;
  if (!revision) throw new Error('La fila de prueba debe tener una revisión');
  const fotos = ['cover', 'front', 'rear', 'edited-1', 'edited-2', 'edited-3'];
  const fields = { ...vehicleDefaults, marca: 'Toyota', modelo: 'Corolla', anio: 2020, kilometros: 100,
    precio: 100, precio_ars: null, descripcion: '', estado: 'Usado' as const, fotos };
  const operations = await Promise.all([updateAuto(id, fields, revision), updateAuto(id, fields, revision)]);
  expect(operations.filter(Boolean)).toHaveLength(1);
  expect(operations.find(Boolean)?.catalog_entry).toMatchObject({
    id, marca: 'Toyota', modelo: 'Corolla', precio: 100, fotos, fotos_total: 6,
    revision: (await getAutoById(id, true))?.revision,
  });
  const catalog = await getPaginatedCatalog({ completePublicCatalog: true });
  expect(catalog.data.find(car => car.id === id)?.fotos).toEqual(fotos);
  const { rows } = await pool.query('SELECT urls, next_attempt_at > now() + interval \'48 hours\' AS deferred FROM media_cleanup_jobs');
  expect(rows).toEqual([{ urls: ['old-photo'], deferred: true }]);
  expect(await claimMediaCleanupJobs(25)).toEqual([]);
});

it('la misma clave de publicación sólo crea un vehículo aun con dos solicitudes simultáneas', async () => {
  const id = randomUUID();
  const fields = { ...vehicleDefaults, marca: 'Toyota', modelo: 'Corolla', anio: 2020, kilometros: 100,
    precio: 100, precio_ars: null, descripcion: '', estado: 'Usado' as const, fotos: ['photo'] };
  const attempts = await Promise.all([createAutoOnce(fields, id), createAutoOnce(fields, id)]);
  expect(attempts.filter(Boolean)).toEqual([id]);
  const { rows } = await pool.query('SELECT id FROM autos');
  expect(rows).toEqual([{ id }]);
});

it('minimiza el registro de chat y retiene sólo los eventos dentro del plazo configurado', async () => {
  vi.stubEnv('CHAT_AUDIT_HMAC_KEY', 'disposable-test-key');
  vi.stubEnv('CHAT_AUDIT_RETENTION_DAYS', '30');
  try {
    await saveChatLog({ ip: '192.0.2.10', sessionId: 'test-session', userMessage: 'hola', aiResponse: 'buen día' });
    await pool.query("INSERT INTO chat_logs (creado_en) VALUES (now() - interval '31 days')");
    await pruneChatLogs();
    const { rows } = await pool.query('SELECT ip_usuario, session_id, mensaje_usuario, respuesta_ia, metadata FROM chat_logs');
    expect(rows).toEqual([{ ip_usuario: expect.stringMatching(/^[a-f0-9]{64}$/), session_id: expect.stringMatching(/^[a-f0-9]{64}$/),
      mensaje_usuario: '', respuesta_ia: '', metadata: { inputLength: 4, outputLength: 8 } }]);
  } finally { vi.unstubAllEnvs(); }
});

it('guarda sólo el recorte, mantiene el historial y rechaza una edición concurrente de esa foto', async () => {
  const id = await createCar(['cover', 'original']);
  await pool.query("UPDATE autos SET precio = 25000, propietario = 'Miguel' WHERE id = $1", [id]);
  const result = await updateAutoPhoto(id, { index: 1, originalUrl: 'original', url: 'cropped' });
  expect(result?.fotos).toEqual(['cover', 'cropped']);
  const row = (await pool.query('SELECT * FROM autos WHERE id = $1', [id])).rows[0];
  expect(row.fotos_historial.cropped).toEqual([expect.objectContaining({ url: 'original' })]);
  expect(row.fotos_historial.original).toBeUndefined();
  expect(Number(row.precio)).toBe(25000);
  expect(row.propietario).toBe('Miguel');
  expect(await getReferencedPhotos(['original'])).toEqual(['original']);
  expect(await updateAutoPhoto(id, { index: 1, originalUrl: 'original', url: 'conflict' })).toBeNull();
});

it('confirma una sola asignación concurrente y conserva las fotos de la unidad', async () => {
  const id = await createCar(['cover']);
  const results = await Promise.all([
    assignAutoOwner(id, { propietario: 'Miguel', propietario_entidad: null }),
    assignAutoOwner(id, { propietario: 'Otra entidad', propietario_entidad: 'Agencia Sur' }),
  ]);
  const committed = results.filter(Boolean);
  expect(committed).toHaveLength(1);
  expect(results).toContain(null);
  const { rows: [saved] } = await pool.query(
    'SELECT id, propietario, propietario_entidad, fotos FROM autos WHERE id = $1', [id],
  );
  expect(saved).toEqual({ ...committed[0], fotos: ['cover'] });
});

it('conserva versiones restaurables y limpia todo el historial al eliminar definitivamente', async () => {
  const id = await createCar(['original']);
  const savedAt = '2026-11-15T12:00:00.000Z';
  const fields = { ...vehicleDefaults, marca: 'Toyota', modelo: 'Corolla', anio: 2020, kilometros: 100,
    precio: 100, precio_ars: null, descripcion: '', estado: 'Usado' as const };
  const edited = await updateAuto(id, { ...fields, fotos: ['edited'], fotos_historial: { edited: [{ url: 'original', savedAt }] } });
  expect(edited?.cleanup_urls).toEqual([]);
  expect(await getReferencedPhotos(['original'])).toEqual(['original']);
  // Otro guardado que omite metadatos conserva el historial existente.
  await updateAuto(id, { ...fields, fotos: ['edited'] });
  expect(await getReferencedPhotos(['original'])).toEqual(['original']);
  const restored = await updateAuto(id, { ...fields, fotos: ['original'], fotos_historial: {} });
  expect(restored?.cleanup_urls).toEqual(['edited']);
  await updateAuto(id, { ...fields, fotos: ['second-edit'], fotos_historial: { 'second-edit': [{ url: 'original', savedAt }] } });
  await pool.query('UPDATE autos SET deleted_at = now() WHERE id = $1', [id]);
  await pool.query('DELETE FROM autos WHERE id = $1', [id]);
  const queued = (await pool.query('SELECT urls FROM media_cleanup_jobs ORDER BY id DESC LIMIT 1')).rows[0].urls;
  expect(queued.sort()).toEqual(['original', 'second-edit']);
  expect(await getReferencedPhotos(['original', 'second-edit'])).toEqual([]);
});

it('dos trabajadores reservan trabajos distintos y omiten filas bloqueadas', async () => {
  await createCar();
  await createCar();
  const lock = await pool.connect();
  try {
    await lock.query('BEGIN');
    const locked = (await lock.query('SELECT id FROM flyer_analysis_jobs ORDER BY id LIMIT 1 FOR UPDATE')).rows[0];
    const [job] = await claimFlyerJobs(1);
    expect(String(job.id)).not.toBe(String(locked.id));
    await lock.query('ROLLBACK');
    const batches = await Promise.all([claimFlyerJobs(1), claimFlyerJobs(1)]);
    const ids = batches.flat().map(row => String(row.id));
    expect(ids).toHaveLength(1);
    expect(ids[0]).toBe(String(locked.id));
  } finally {
    await lock.query('ROLLBACK');
    lock.release();
  }
});

it('cierra como fallido un tercer intento interrumpido, sin dejarlo en processing', async () => {
  await createCar();
  await pool.query("UPDATE flyer_analysis_jobs SET status='processing', attempts=3, processed_at=now()-interval '11 minutes'");
  expect(await claimFlyerJobs(1)).toEqual([]);
  const job = (await pool.query('SELECT * FROM flyer_analysis_jobs')).rows[0];
  expect(job.status).toBe('failed');
  expect(job.last_error).toContain('agotados');
  expect(await claimFlyerJobs(1)).toEqual([]);
});

it('recupera una reserva vencida y rechaza al propietario de un intento anterior', async () => {
  const id = await createCar();
  const [oldJob] = await claimFlyerJobs(1);
  await pool.query("UPDATE flyer_analysis_jobs SET processed_at=now()-interval '11 minutes'");
  const [newJob] = await claimFlyerJobs(1);
  expect(newJob.attempts).toBe(2);
  expect(await completeFlyerAnalysis(id, ['old-photo'], 'Resultado viejo', oldJob)).toBe(false);
  expect(await completeFlyerAnalysis(id, ['old-photo'], 'Resultado vigente', newJob)).toBe(true);
  expect((await pool.query('SELECT financiacion_detalle FROM autos WHERE id=$1', [id])).rows[0].financiacion_detalle).toBe('Resultado vigente');
});

it('una edición de fotos descarta el resultado viejo y crea un análisis independiente', async () => {
  const id = await createCar();
  const [oldJob] = await claimFlyerJobs(1);
  await updateAuto(id, { ...vehicleDefaults, marca: 'Toyota', modelo: 'Corolla', anio: 2023, kilometros: 10, precio: 20000, precio_ars: null, descripcion: '', estado: 'Usado' as const, fotos: ['new-photo'] });
  const [newJob] = await claimFlyerJobs(1);
  expect(await completeFlyerAnalysis(id, ['new-photo'], 'Nueva financiación', newJob)).toBe(true);
  expect(await completeFlyerAnalysis(id, ['old-photo'], 'Financiación vieja', oldJob)).toBe(false);
  const car = (await pool.query('SELECT * FROM autos WHERE id=$1', [id])).rows[0];
  expect(car.financiacion_detalle).toBe('Nueva financiación');
  expect((await pool.query('SELECT count(*)::int AS count FROM media_cleanup_jobs')).rows[0].count).toBe(1);
});

it('un error de persistencia revierte también la confirmación del trabajo', async () => {
  const id = await createCar();
  const [job] = await claimFlyerJobs(1);
  await pool.query("ALTER TABLE autos ADD CONSTRAINT reject_analysis CHECK (financiacion_detalle IS DISTINCT FROM 'reject')");
  try {
    await expect(completeFlyerAnalysis(id, ['old-photo'], 'reject', job)).rejects.toThrow();
    expect((await pool.query('SELECT status FROM flyer_analysis_jobs WHERE id=$1', [job.id])).rows[0].status).toBe('processing');
    await failFlyerJob(job, 'Persistencia rechazada');
    expect((await pool.query('SELECT status FROM flyer_analysis_jobs WHERE id=$1', [job.id])).rows[0].status).toBe('failed');
  } finally {
    await pool.query('ALTER TABLE autos DROP CONSTRAINT reject_analysis');
  }
});

it('persiste compensaciones de subidas sin asociarlas a un vehículo', async () => {
  const id = await enqueueMediaCleanup(['https://photos.example/autos/new.webp'], 'R2 no disponible');
  const [job] = await claimMediaCleanupJobs(25);
  expect(String(job.id)).toBe(String(id));
  expect(job.urls).toEqual(['https://photos.example/autos/new.webp']);
});

it('reserva la limpieza una sola vez y descarta los resultados de una reserva vencida', async () => {
  const id = await enqueueMediaCleanup(['old'], 'R2 no disponible');
  const reserved = (await Promise.all([claimMediaCleanupJobs(2), claimMediaCleanupJobs(2)])).flat();
  expect(reserved).toHaveLength(1);
  await pool.query("UPDATE media_cleanup_jobs SET lease_until = now() - interval '1 second' WHERE id = $1", [id]);
  const [reclaimed] = await claimMediaCleanupJobs(1);
  expect(reclaimed.id).toBe(id);
  expect(reclaimed.lease).not.toBe(reserved[0].lease);
  expect(await markMediaCleanupComplete(reserved[0])).toBe(false);
  await markMediaCleanupFailed(reserved[0], 'Resultado anterior');
  await markMediaCleanupFailed(reclaimed, 'Error vigente');
  expect((await pool.query('SELECT attempts, last_error, lease_until, processed_at FROM media_cleanup_jobs')).rows).toEqual([
    { attempts: 1, last_error: 'Error vigente', lease_until: null, processed_at: null },
  ]);
  expect(await claimMediaCleanupJobs(1)).toEqual([]);
});

it('conserva vendidos históricos sin fecha y requiere su condición para volver al catálogo', async () => {
  const historical = await createCar();
  const current = await createCar();
  await pool.query("UPDATE autos SET estado = 'Vendido', deleted_at = now() WHERE id = $1", [historical]);
  expect(await restoreAuto(historical)).toMatchObject({ estado: 'Vendido', sold_at: null });
  expect(await markAutoSold(historical)).toMatchObject({ sold_at: null });
  expect(await markAutoSold(current)).toMatchObject({ sold_at: expect.any(Date) });
  const filters = { sold: 'only' } as const;
  const sorted = await getPaginatedCatalog(filters, true);
  expect(sorted.data.map(car => car.id)).toEqual([current, historical]);
  const { selectCatalog } = await import('../../src/lib/catalogQuery.js');
  const snapshot: CatalogPage = JSON.parse(JSON.stringify(sorted));
  expect(selectCatalog(snapshot, filters, { admin: true }).data.map(car => car.id)).toEqual([current, historical]);

  expect(await unmarkAutoSold(historical)).toBeNull();
  expect(await getAutoById(historical)).toBeNull();
  expect(await unmarkAutoSold(historical, 'Reservado')).toMatchObject({ sold_at: null });
  expect(await getAutoById(historical)).toMatchObject({ estado: 'Reservado' });
});

it('busca marca, transmisión y equipamiento con datos controlados', async () => {
  await pool.query("INSERT INTO configuracion (clave, valor) VALUES ('usd_to_ars_rate','1200'),('catalog_version','1')");
  await pool.query(`INSERT INTO autos (marca, modelo, descripcion, transmision, precio, anio, fotos) VALUES
    ('Renault','Koleos CVT','Caja automática CVT','Automática',30000,2024,ARRAY['renault-photo']),
    ('Toyota','Corolla','Tapizado de cuero','Manual',20000,2023,ARRAY['toyota-photo']),
    ('Ford','Ka','Cinco puertas','Manual',10000,2020,ARRAY['ford-photo'])`);
  expect((await getPaginatedCatalog({ query: 'renault cvt' })).data.map(car => car.marca)).toEqual(['Renault']);
  const cvt = await getPaginatedCatalog({ query: 'cvt' });
  expect(cvt.total).toBe(1);
  expect((await getPaginatedCatalog({ query: 'caja automatica cvt' })).total).toBe(cvt.total);
  expect((await getPaginatedCatalog({ query: 'toyota cuero' })).data.map(car => car.marca)).toEqual(['Toyota']);
  const catalog = await getPaginatedCatalog({ pageSize: 2 });
  expect(catalog.total).toBe(3);
  expect(catalog.data).toHaveLength(2);
  expect(catalog.data[0]).not.toHaveProperty('clean_corpus');
});

const carValues = { ...vehicleDefaults, marca: 'Toyota', modelo: 'Corolla', anio: 2023, kilometros: 10, precio: 20000, precio_ars: null, descripcion: '', estado: 'Usado' as const };
async function financedCar(photos = ['normal', 'plate']) {
  const id = await createCar(photos);
  const [job] = await claimFlyerJobs(1);
  await completeFlyerAnalysis(id, photos, 'Condiciones vigentes', job, 'plate');
  return id;
}
async function readCar(id: string) { return (await pool.query('SELECT * FROM autos WHERE id=$1', [id])).rows[0]; }

it('reordenar conserva el detalle y su foto; no crea trabajos ni dispara otro análisis', async () => {
  const id = await financedCar();
  const updated = await updateAuto(id, { ...carValues, fotos: ['plate', 'normal'] });
  expect(updated?.photos_changed).toBe(false);
  expect(updated?.needs_flyer_scan).toBe(false);
  expect((await readCar(id)).financiacion_detalle).toBe('Condiciones vigentes');
  expect((await readCar(id)).financiacion_foto_url).toBe('plate');
  expect((await pool.query('SELECT count(*)::int n FROM flyer_analysis_jobs')).rows[0].n).toBe(1);
  expect(await claimFlyerJobs(1)).toEqual([]);
});

it('agregar una foto conserva la financiación y encola sólo la foto nueva, aunque esté al principio', async () => {
  const id = await financedCar();
  await updateAuto(id, { ...carValues, fotos: ['new', 'normal', 'plate'] });
  const [job] = await claimFlyerJobs(1);
  expect(job.candidate_urls).toEqual(['new']);
  expect(job.financiacion_foto_url).toBe('plate');
  expect(job.financiacion_detalle).toBe('Condiciones vigentes');
  await recordNonFinancingPhoto(job, 'new');
  await completeFlyerAnalysis(id, job.fotos!, job.financiacion_detalle ?? null, job, job.financiacion_foto_url);
  expect((await readCar(id)).financiacion_detalle).toBe('Condiciones vigentes');
});

it('eliminar una foto normal no borra las condiciones ni crea otro trabajo', async () => {
  const id = await financedCar();
  const updated = await updateAuto(id, { ...carValues, fotos: ['plate'] });
  expect(updated?.needs_flyer_scan).toBe(false);
  expect((await readCar(id)).financiacion_detalle).toBe('Condiciones vigentes');
  expect(await claimFlyerJobs(1)).toEqual([]);
  expect((await pool.query('SELECT count(*)::int n FROM flyer_analysis_jobs')).rows[0].n).toBe(1);
});

it('eliminar la placa deja null inmediatamente y busca otra entre las fotos restantes', async () => {
  const id = await financedCar(['other-plate', 'normal', 'plate']);
  await updateAuto(id, { ...carValues, fotos: ['other-plate', 'normal'] });
  const car = await readCar(id);
  expect(car.financiacion_detalle).toBeNull();
  expect(car.financiacion_foto_url).toBeNull();
  const [job] = await claimFlyerJobs(1);
  expect(new Set(job.candidate_urls)).toEqual(new Set(['other-plate', 'normal']));
  await completeFlyerAnalysis(id, job.fotos!, 'Otras condiciones', job, 'other-plate');
  expect((await readCar(id)).financiacion_foto_url).toBe('other-plate');
});

it('retira todas las fotos sin encolar trabajo y rechaza la respuesta pendiente', async () => {
  const id = await createCar(['plate']);
  const [job] = await claimFlyerJobs(1);
  await updateAuto(id, { ...carValues, fotos: [] });
  expect(await completeFlyerAnalysis(id, ['plate'], 'Viejas', job, 'plate')).toBe(false);
  expect((await readCar(id)).financiacion_detalle).toBeNull();
  expect((await readCar(id)).financiacion_foto_url).toBeNull();
});

it('un reordenamiento durante OCR permite confirmar el mismo contenido sin repetirlo', async () => {
  const id = await createCar(['plate', 'normal']);
  const [job] = await claimFlyerJobs(1);
  await updateAuto(id, { ...carValues, fotos: ['normal', 'plate'] });
  expect(await completeFlyerAnalysis(id, job.fotos!, 'Vigentes', job, 'plate')).toBe(true);
  expect((await readCar(id)).financiacion_detalle).toBe('Vigentes');
});

it('recupera progreso sin consumir intentos y sin modificar la revisión pública por cada foto negativa', async () => {
  const id = await createCar(['one', 'two']);
  const [job] = await claimFlyerJobs(1);
  const version = (await pool.query("SELECT valor FROM configuracion WHERE clave='catalog_version'")).rows[0].valor;
  await recordNonFinancingPhoto(job, 'two');
  expect((await pool.query("SELECT valor FROM configuracion WHERE clave='catalog_version'")).rows[0].valor).toBe(version);
  await failFlyerJob(job, 'Budget with progress', { continueScan: true });
  const [next] = await claimFlyerJobs(1);
  expect(next.attempts).toBe(1);
  expect(next.checked_urls).toEqual(['two']);
  await recordNonFinancingPhoto(next, 'one');
  await completeFlyerAnalysis(id, next.fotos!, null, next);
  await updateAuto(id, { ...carValues, fotos: ['new', 'two', 'one'] });
  const [added] = await claimFlyerJobs(1);
  expect(added.candidate_urls).toEqual(['new']);
  expect(new Set(added.checked_urls)).toEqual(new Set(['one', 'two']));
});

it('datos históricos sin foto origen se invalidan al borrar y se vuelven a verificar', async () => {
  const id = await createCar(['unknown', 'normal']);
  const [initial] = await claimFlyerJobs(1);
  await completeFlyerAnalysis(id, initial.fotos!, 'Resumen histórico', initial);
  await updateAuto(id, { ...carValues, fotos: ['unknown'] });
  expect((await readCar(id)).financiacion_detalle).toBeNull();
  expect((await claimFlyerJobs(1))[0].candidate_urls).toEqual(['unknown']);
});

it('el trigger sigue funcionando tras aplicar de nuevo la migración, sin borrar datos', async () => {
  const id = await financedCar();
  await pool.query(await readFile(new URL('../../migrations/010_financing_photo_tracking.sql', import.meta.url), 'utf8'));
  expect((await readCar(id)).financiacion_foto_url).toBe('plate');
  await updateAuto(id, { ...carValues, fotos: ['plate', 'normal'] });
  expect(await claimFlyerJobs(1)).toEqual([]);
});

it('integra el OCR de fin a fin: barrido completo inverso, origen y reemplazo sólo por foto nueva', async () => {
  vi.stubEnv('GOOGLE_GENERATIVE_AI_API_KEY', 'integration-test-key');
  vi.stubEnv('R2_PUBLIC_URL', 'https://photos.example');
  const photoUrl = (name: string) => `https://photos.example/autos/${name}.webp`;
  vi.stubGlobal('fetch', vi.fn(async (url: string | URL) => new Response(new URL(url).pathname.split('/').at(-1)?.replace('.webp', ''), { headers: { 'content-type': 'image/webp' } })));
  runtime.generate.mockImplementation(async ({ messages }) => {
    const image = messages[0].content[1].data.toString();
    return { text: JSON.stringify(image.includes('plate') ? { es_flyer: true, resumen_markdown: `Condiciones: ${image}` } : { es_flyer: false }) };
  });
  try {
    const photos = ['plate', 'normal-1', 'normal-2', 'normal-3'].map(photoUrl);
    const id = await createCar(photos);
    expect(await scanCarForFinancing(id, photos)).toBe('Condiciones: plate');
    expect(vi.mocked(fetch).mock.calls.map(([url]) => url)).toEqual([...photos].reverse());
    expect((await readCar(id)).financiacion_foto_url).toBe(photoUrl('plate'));
    vi.mocked(fetch).mockClear();
    const next = [photoUrl('new-plate'), ...photos];
    await updateAuto(id, { ...carValues, fotos: next });
    expect(await scanCarForFinancing(id, next)).toBe('Condiciones: new-plate');
    expect(vi.mocked(fetch).mock.calls.map(([url]) => url)).toEqual([photoUrl('new-plate')]);
    expect((await readCar(id)).financiacion_foto_url).toBe(photoUrl('new-plate'));
    await updateAuto(id, { ...carValues, fotos: [...next].reverse() });
    expect(await claimFlyerJobs(1)).toEqual([]);
    expect((await readCar(id)).financiacion_detalle).toBe('Condiciones: new-plate');
  } finally { vi.unstubAllGlobals(); vi.unstubAllEnvs(); }
});

it('el vencimiento durante la reserva registra failed en SQL y nunca deja processing', async () => {
  await createCar();
  const controller = new AbortController();
  const original = runtime.sql;
  if (!original) throw new Error('Falta el adaptador SQL de prueba');
  runtime.sql = Object.assign(async (parts: TemplateStringsArray, ...values: unknown[]) => {
    const rows = await original(parts, ...values);
    if (parts.join('').includes('FOR UPDATE OF j SKIP LOCKED')) controller.abort(new Error('Deadline during claim'));
    return rows;
  }, { unsafe: original.unsafe });
  try {
    expect(await processPendingFlyerJobs(1, { signal: controller.signal })).toEqual({ processed: 1, completed: 0 });
    const job = (await pool.query('SELECT status, last_error FROM flyer_analysis_jobs')).rows[0];
    expect(job.status).toBe('failed');
    expect(job.last_error).toBe('Deadline during claim');
  } finally { runtime.sql = original; }
});

it('omite fotos de un origen externo y vuelve a intentar errores de descarga de R2', async () => {
  vi.stubEnv('R2_PUBLIC_URL', 'https://photos.example');
  vi.stubEnv('GOOGLE_GENERATIVE_AI_API_KEY', 'test-google-key');
  const photos = ['https://photos.example/autos/plate.webp', 'https://external.example/legacy.webp'];
  const id = await createCar(photos);
  const download = vi.fn()
    .mockResolvedValueOnce(new Response(null, { status: 503 }))
    .mockResolvedValueOnce(new Response('plate', { headers: { 'content-type': 'image/webp' } }));
  vi.stubGlobal('fetch', download);
  runtime.generate.mockResolvedValue({ text: JSON.stringify({ es_flyer: true, resumen_markdown: 'Condiciones verificadas' }) });
  try {
    await expect(scanCarForFinancing(id, photos)).rejects.toThrow('No se pudo leer');
    expect((await pool.query('SELECT status, checked_urls FROM flyer_analysis_jobs')).rows).toEqual([
      { status: 'failed', checked_urls: [photos[1]] },
    ]);
    await pool.query("UPDATE flyer_analysis_jobs SET processed_at = now() - interval '6 minutes'");
    expect(await scanCarForFinancing(id, photos)).toBe('Condiciones verificadas');
    expect(download.mock.calls.map(([url]) => url)).toEqual([photos[0], photos[0]]);
  } finally {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  }
});

it('guarda y restaura configuraciones por revisión, y omite escrituras repetidas', async () => {
  const key = 'centronea_carousel_config';
  const before = '{"initialCars":[],"cycleOverride":null}';
  const first = '{"initialCars":[],"cycleOverride":1}';
  const second = '{"initialCars":[],"cycleOverride":2}';
  expect(await getConfigSetting(key)).toEqual({ value: null, revision: 'missing' });
  expect(await updateConfig(key, before, 'missing')).toEqual({ revision: '0', changed: true });
  const metadata = async () => (await pool.query('SELECT xmin::text, actualizado_en FROM configuracion WHERE clave=$1', [key])).rows[0];
  const original = await metadata();
  expect(await updateConfig(key, before, '0')).toEqual({ revision: '0', changed: false });
  expect(await metadata()).toEqual(original);
  expect(await updateConfig(key, before, 'missing')).toBeNull();
  const competing = await Promise.all([updateConfig(key, first, '0'), updateConfig(key, second, '0')]);
  expect(competing).toEqual(expect.arrayContaining([{ revision: '1', changed: true }, null]));
  expect(await updateConfig(key, before, '0')).toBeNull();
  expect(await updateConfig(key, before, '1')).toEqual({ revision: '2', changed: true });
  expect(await getConfigSetting(key)).toEqual({ value: before, revision: '2' });
});

it('la consulta local coincide con SQL en búsquedas, monedas, tipos, orden y páginas', async () => {
  const { selectCatalog } = await import('../../src/lib/catalogQuery.js');
  await pool.query("INSERT INTO configuracion (clave,valor) VALUES ('usd_to_ars_rate','1200')");
  await pool.query(`INSERT INTO autos (marca,modelo,descripcion,transmision,precio,precio_ars,anio,estado,tipo_vehiculo,kilometros,fotos) VALUES
    ('Renault','Koleos CVT','Caja automática CVT','Automática',30000,NULL,2024,'Usado','auto',40000,ARRAY['r']),
    ('Toyota','Corolla','Tapizado de cuero','Manual',20000,NULL,2023,'Usado','auto',20000,ARRAY['t']),
    ('Ford','Ka MT','Cinco puertas','Mecánica',NULL,12000000,2020,'Usado','auto',50000,ARRAY['f']),
    ('Honda','Wave','Moto urbana','Manual',1500,NULL,2026,'Nuevo','moto',0,ARRAY['h']),
    ('Citroën','C_3','Edición','Mecánica',10000,NULL,2022,'Usado','auto',10000,ARRAY['c1']),
    ('Citroën','CX3','Edición',NULL,10000,NULL,2021,'Usado','auto',10000,ARRAY['c2'])`);
  for (const admin of [false, true]) {
    const snapshot: CatalogPage = JSON.parse(JSON.stringify(await getPaginatedCatalog({ pageSize: 100 }, admin)));
    for (const query of ['', 'renault cvt', 'caja automática', 'Toyota cuero', 'mecánica', 'Citroen C_3', '0']) {
      for (const sortBy of ['price_asc', 'price_desc', 'year_desc', ...(admin ? ['created_desc', 'published_asc'] : [])]) {
        const filters = { query, sortBy, page: 1, pageSize: 2 };
        const sqlResult = await getPaginatedCatalog(filters, admin);
        const local = selectCatalog(snapshot, filters, { admin });
        expect(local.data.map(car => car.id), JSON.stringify({ admin, filters, snapshot })).toEqual(sqlResult.data.map(car => car.id));
        expect(local.total).toBe(sqlResult.total);
      }
    }
    const cases = [
      { currency: 'USD', minPrice: 0, maxPrice: 10000 }, { currency: 'ARS', minPrice: 12000000, maxPrice: 24000000 },
      { estado: 'Nuevo' }, { tipo_vehiculo: 'moto' }, { page: 2, pageSize: 2 },
    ] satisfies CatalogQuery[];
    for (const filters of cases) {
      const sqlResult = await getPaginatedCatalog(filters, admin);
      expect(selectCatalog(snapshot, filters, { admin }).data.map(car => car.id)).toEqual(sqlResult.data.map(car => car.id));
    }
  }
});

it('un cambio de fotos conserva candidatas no resueltas incluso si el trabajo anterior agotó intentos', async () => {
  const id = await financedCar();
  await updateAuto(id, { ...carValues, fotos: ['normal', 'plate', 'unverified-new-plate'] });
  await pool.query("UPDATE flyer_analysis_jobs SET status='failed', attempts=3 WHERE id=(SELECT max(id) FROM flyer_analysis_jobs)");
  await updateAuto(id, { ...carValues, fotos: ['normal', 'plate', 'unverified-new-plate', 'new-normal'] });
  const [job] = await claimFlyerJobs(1);
  expect(job.attempts).toBe(1);
  expect(new Set(job.candidate_urls)).toEqual(new Set(['unverified-new-plate', 'new-normal']));
});

it('también cierra trabajos reemplazados, sin dejarlos processing cuando una edición los vuelve obsoletos', async () => {
  const id = await createCar(['old']);
  const [old] = await claimFlyerJobs(1);
  await updateAuto(id, { ...carValues, fotos: ['new'] });
  expect(await recordNonFinancingPhoto(old, 'old')).toBe(false);
  expect(await completeFlyerAnalysis(id, ['old'], 'Obsoletas', old, 'old')).toBe(false);
  expect((await pool.query('SELECT status FROM flyer_analysis_jobs WHERE id=$1', [old.id])).rows[0].status).toBe('completed');
  const [next] = await claimFlyerJobs(1);
  await updateAuto(id, { ...carValues, fotos: ['newer'] });
  expect((await claimFlyerJobs(1))[0].id).not.toBe(next.id);
  expect((await pool.query('SELECT status FROM flyer_analysis_jobs WHERE id=$1', [next.id])).rows[0].status).toBe('completed');
});


function neonTransactionOnPostgres(): TestSql {
  const compile = neon(connectionString!);
  type Query = ReturnType<typeof compile>;
  const execute = (statement: Query, connection: Pick<Pool, 'query'>) => {
    const data = statement.queryData;
    const { query, params } = 'toParameterizedQuery' in data ? data.toParameterizedQuery() : data;
    return connection.query(query, params).then(result => result.rows);
  };
  return Object.assign((strings: TemplateStringsArray, ...values: unknown[]) => {
    const statement = compile(strings, ...values);
    return Object.assign(statement, {
      then: (...callbacks: Parameters<Promise<unknown[]>['then']>) => execute(statement, pool).then(...callbacks),
    });
  }, {
    unsafe: compile.unsafe,
    async transaction(statements: Query[]) {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const results = [];
        for (const statement of statements) results.push(await execute(statement, client));
        await client.query('COMMIT');
        return results;
      } catch (error) {
        await client.query('ROLLBACK');
        throw error;
      } finally {
        client.release();
      }
    },
  }) as unknown as TestSql;
}

it('confirma edición, historial y recibo una sola vez ante dos envíos simultáneos', async () => {
  const id = await createCar(['original']);
  const operation = { id: randomUUID(), fingerprint: 'replace-photo' };
  runtime.sql = neonTransactionOnPostgres();
  try {
    const first = { ...operation };
    const second = { ...operation };
    const image = { index: 0, originalUrl: 'original', url: 'cropped' };
    const results = await Promise.all([updateAutoPhoto(id, image, first), updateAutoPhoto(id, image, second)]);
    expect(results[0]).toEqual(results[1]);
    expect(results[0]?.edit_revision).toBe('1');
    expect(await getAutoById(id, true)).toMatchObject({ fotos_historial: { cropped: [{ url: 'original' }] } });
    await expect(updateAutoPhoto(id, image, { ...operation, fingerprint: 'different' })).rejects.toMatchObject({ status: 409 });
    expect((await pool.query('SELECT count(*)::int AS count FROM admin_operation_receipts')).rows[0].count).toBe(1);
  } finally {
    runtime.sql = testSql(pool);
  }
});

it('restablece solo el original de la posición y confirma una sola limpieza al reintentar', async () => {
  const id = await createCar(['original', 'interior']);
  await updateAutoPhoto(id, { index: 0, originalUrl: 'original', url: 'first-crop' });
  await updateAutoPhoto(id, { index: 0, originalUrl: 'first-crop', url: 'second-crop' });
  const photo = { index: 0, originalUrl: 'second-crop', url: 'original' };
  const operation = { id: randomUUID(), fingerprint: 'restore-photo' };
  runtime.sql = neonTransactionOnPostgres();
  try {
    for (const invalid of [{ ...photo, originalUrl: 'first-crop' }, { ...photo, url: 'first-crop' }, { ...photo, index: 1 }]) {
      expect(await restoreAutoPhoto(id, invalid, { ...operation })).toBeNull();
    }
    const [first, replay] = await Promise.all([
      restoreAutoPhoto(id, photo, { ...operation }), restoreAutoPhoto(id, photo, { ...operation }),
    ]);
    expect(first).toMatchObject({ fotos: ['original', 'interior'], edit_revision: '3', photo_history: [] });
    expect(replay).toEqual(first);
    expect(await getAutoById(id, true)).toMatchObject({ fotos_historial: {} });
    expect(await getReferencedPhotos(['original', 'first-crop', 'second-crop'])).toEqual(['original']);
    const { rows } = await pool.query("SELECT urls, next_attempt_at > now() + interval '48 hours' AS deferred FROM media_cleanup_jobs");
    expect(rows).toEqual([{ urls: expect.arrayContaining(['first-crop', 'second-crop']), deferred: true }]);
  } finally {
    runtime.sql = testSql(pool);
  }
});

it('mantiene el recibo exacto de cotización y rechaza una revisión anterior', async () => {
  runtime.sql = neonTransactionOnPostgres();
  try {
    const first = { id: randomUUID(), fingerprint: 'rate-1500', version: undefined as string | undefined };
    const second = { id: randomUUID(), fingerprint: 'rate-1550', version: undefined as string | undefined };
    expect(await writeExchangeRate(1500, null, first)).toEqual({ value: 1500, revision: '0' });
    expect(await writeExchangeRate(1550, '0', second)).toEqual({ value: 1550, revision: '1' });
    expect(BigInt(second.version!)).toBeGreaterThan(BigInt(first.version!));
    const retry = { ...first, version: undefined };
    expect(await writeExchangeRate(1500, null, retry)).toEqual({ value: 1500, revision: '0' });
    expect(retry.version).toBe(first.version);
    expect(await writeExchangeRate(1600, '0', { id: randomUUID(), fingerprint: 'stale' })).toBeNull();
  } finally {
    runtime.sql = testSql(pool);
  }
});

it('permite guardar el precio tras el OCR y conserva el resultado de financiación', async () => {
  const id = await createCar(['plate']);
  const [job] = await claimFlyerJobs(1);
  expect(await completeFlyerAnalysis(id, ['plate'], 'Cuotas vigentes', job, 'plate')).toBe(true);
  const result = await updateAuto(id, { ...carValues, fotos: ['plate'], precio: 22000 }, 'edit:0');
  expect(result?.edit_revision).toBe('1');
  expect(await getAutoById(id, true)).toMatchObject({ financiacion_detalle: 'Cuotas vigentes' });
});


it('vacía sólo la instancia confirmada de cada auto en papelera y recupera el recibo tras el borrado', async () => {
  const confirmed = await createCar(['old-photo']);
  const later = await createCar(['other-photo']);
  runtime.sql = neonTransactionOnPostgres();
  try {
    const trash = await deleteAuto(confirmed, { id: randomUUID(), fingerprint: 'trash' });
    expect(trash?.deleted_at).toBeTruthy();
    await deleteAuto(later, { id: randomUUID(), fingerprint: 'later-trash' });
    const op = { id: randomUUID(), fingerprint: 'targeted-trash' };
    const targets = [{ id: confirmed, deleted_at: trash!.deleted_at! }];
    expect(await emptyTrash(targets, { ...op })).toEqual({ count: 1 });
    expect(await emptyTrash(targets, { ...op })).toEqual({ count: 1 });
    expect(await getAutoById(confirmed, true)).toBeNull();
    expect(await getAutoById(later, true)).toBeTruthy();
    expect((await pool.query('SELECT urls FROM media_cleanup_jobs')).rows).toEqual([{ urls: ['old-photo'] }]);
  } finally {
    runtime.sql = testSql(pool);
  }
});

it('revierte el cambio de foto y la outbox si registrar el recibo falla', async () => {
  const id = await createCar(['old']);
  await pool.query("ALTER TABLE admin_operation_receipts ADD CONSTRAINT simulated_receipt_failure CHECK (fingerprint <> 'fail')");
  runtime.sql = neonTransactionOnPostgres();
  try {
    await expect(updateAutoPhoto(id, { index: 0, originalUrl: 'old', url: 'new' },
      { id: randomUUID(), fingerprint: 'fail' })).rejects.toMatchObject({ code: '23514' });
    expect(await getAutoById(id, true)).toMatchObject({ fotos: ['old'], fotos_historial: {} });
    expect((await pool.query('SELECT count(*)::int AS count FROM flyer_analysis_jobs')).rows[0].count).toBe(1);
  } finally {
    runtime.sql = testSql(pool);
    await pool.query('ALTER TABLE admin_operation_receipts DROP CONSTRAINT simulated_receipt_failure');
  }
});

it('confirma un alta y una edición con sus trabajos derivados y conserva ambos recibos', async () => {
  const id = randomUUID();
  const create = { id: randomUUID(), fingerprint: 'vehicle-create' };
  const edit = { id: randomUUID(), fingerprint: 'vehicle-edit' };
  const data = { ...carValues, fotos: ['old'] };
  runtime.sql = neonTransactionOnPostgres();
  try {
    expect(await createAutoOnce(data, id, { ...create })).toBe(id);
    expect(await createAutoOnce(data, id, { ...create })).toBe(id);
    const edited = { ...carValues, precio: 25000, fotos: ['new'] };
    const first = await updateAuto(id, edited, 'edit:0', { ...edit });
    expect(first?.edit_revision).toBe('1');
    expect((await updateAuto(id, edited, 'edit:0', { ...edit }))?.cleanup_job_id).toBe(first?.cleanup_job_id);
    expect((await pool.query('SELECT count(*)::int AS count FROM media_cleanup_jobs')).rows[0].count).toBe(1);
    expect((await pool.query('SELECT count(*)::int AS count FROM flyer_analysis_jobs')).rows[0].count).toBe(2);
  } finally {
    runtime.sql = testSql(pool);
  }
});


it('acepta el esquema 016 con el rol de aplicación y detecta la falta de permisos o de revisión', async () => {
  const connection = await pool.connect();
  try {
    await connection.query('BEGIN');
    await connection.query(`SET LOCAL ROLE ${restrictedRole}`);
    expect((await connection.query(adminOperationSchemaQuery)).rows).toEqual([{ ready: true }]);
    await connection.query('RESET ROLE');
    await connection.query(`REVOKE DELETE ON admin_operation_receipts FROM ${restrictedRole}`);
    await connection.query(`SET LOCAL ROLE ${restrictedRole}`);
    expect((await connection.query(adminOperationSchemaQuery)).rows).toEqual([{ ready: false }]);
    await connection.query('RESET ROLE');
    await connection.query('ALTER TABLE autos DISABLE TRIGGER trg_autos_edit_revision');
    expect((await connection.query(adminOperationSchemaQuery)).rows).toEqual([{ ready: false }]);
  } finally {
    try { await connection.query('ROLLBACK'); } finally { connection.release(); }
  }
  await inMigrationSchema(async (connection, name) => {
    await connection.query(`SET search_path TO ${name}`);
    expect((await connection.query(adminOperationSchemaQuery)).rows[0]?.ready).not.toBe(true);
  });
});
