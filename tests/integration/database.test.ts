import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import type { Pool } from '@neondatabase/serverless';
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
import { assignAutoOwner, createAutoOnce, getAutoById, getPaginatedCatalog, getReferencedPhotos, updateAuto, updateAutoPhoto } from '../../api/_repositories/autosRepository.js';
import { enqueueMediaCleanup, getPendingMediaCleanupJobs } from '../../api/_repositories/mediaCleanupRepository.js';
import { pruneChatLogs, saveChatLog } from '../../api/_repositories/chatLogsRepository.js';
import { claimCatalogReport, getCatalogReport, getPolicyRevision, insertAiAttempt, listAiUsage, publishPolicy, restorePolicy, storeCatalogReport } from '../../api/_repositories/aiOperationsRepository.js';
import { defaultAiPolicy } from '../../shared/aiPolicy.js';

const connectionString = process.env.TEST_DATABASE_URL;
if (!connectionString) throw new Error('TEST_DATABASE_URL es obligatoria para test:database. Usá una base de pruebas.');
const schema = `quality_${randomUUID().replaceAll('-', '')}`;
const { Pool: PgPool } = createRequire(import.meta.url)('pg') as { Pool: typeof Pool };
const admin = new PgPool({ connectionString, max: 1 });
const pool = new PgPool({ connectionString, options: `-c search_path=${schema},public`, max: 6 });
const vehicleDefaults = { color: '', combustible: '', transmision: '', ubicacion: 'Resistencia, Chaco', tipo_vehiculo: 'auto', propietario_entidad: null } as const;

beforeAll(async () => {
  await admin.query(`CREATE SCHEMA ${schema}`);
  runtime.sql = Object.assign(async (parts: TemplateStringsArray, ...values: unknown[]) => {
    const parameters: unknown[] = [];
    const query = parts.reduce((text, part, index) => {
      if (!index) return part;
      const value = values[index - 1];
      if (value && typeof value === 'object' && raw in value) return text + value[raw] + part;
      parameters.push(value);
      return `${text}$${parameters.length}${part}`;
    }, '');
    return (await pool.query(query, parameters)).rows;
  }, { unsafe: (text: string) => ({ [raw]: text }) });
  await pool.query(`
    CREATE TABLE autos (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(), marca text, modelo text, color text,
      combustible text, transmision text, ubicacion text, anio integer, kilometros integer,
      precio numeric, precio_ars numeric, descripcion text, estado text DEFAULT 'Usado',
      tipo_vehiculo text DEFAULT 'auto', fotos text[] DEFAULT '{}',
      fecha_agregacion timestamptz DEFAULT now(), updated_at timestamptz DEFAULT now(),
      deleted_at timestamptz, sold_at timestamptz
    );
    CREATE TABLE configuracion (clave text PRIMARY KEY, valor text, actualizado_en timestamptz);
  `);
  // Ejecutar las migraciones reales de outbox y su trigger, dentro del esquema aislado.
  for (const file of ['001_media_cleanup_jobs.sql', '002_chat_logs.sql', '003_recycle_bin_soft_delete.sql', '006_car_financing_details.sql', '009_atomic_catalog_revision.sql', '010_financing_photo_tracking.sql', '011_car_owner.sql', '012_photo_edit_history.sql', '013_delay_catalog_photo_cleanup.sql', '014_ai_provider_policy.sql']) {
    await pool.query(await readFile(new URL(`../../migrations/${file}`, import.meta.url), 'utf8'));
  }
});

afterAll(async () => {
  await pool.end();
  await admin.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`);
  await admin.end();
});

beforeEach(async () => {
  await pool.query('TRUNCATE autos, flyer_analysis_jobs, media_cleanup_jobs, configuracion, chat_logs, ai_model_policy, ai_usage_events, ai_catalog_reports RESTART IDENTITY CASCADE');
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
  return (await pool.query<{ id: string }>('INSERT INTO autos (marca, modelo, fotos) VALUES ($1,$2,$3) RETURNING id', ['Toyota', 'Corolla', photos])).rows[0].id;
}

it('acepta una sola edición concurrente con la revisión de origen y difiere el borrado de sus fotos', async () => {
  const id = await createCar();
  const revision = (await getAutoById(id, true))?.revision;
  if (!revision) throw new Error('La fila de prueba debe tener una revisión');
  const fields = { ...vehicleDefaults, marca: 'Toyota', modelo: 'Corolla', anio: 2020, kilometros: 100,
    precio: 100, precio_ars: null, descripcion: '', estado: 'Usado' as const, fotos: ['new-photo'] };
  const operations = await Promise.all([updateAuto(id, fields, revision), updateAuto(id, fields, revision)]);
  expect(operations.filter(Boolean)).toHaveLength(1);
  const { rows } = await pool.query('SELECT urls, next_attempt_at > now() + interval \'48 hours\' AS deferred FROM media_cleanup_jobs');
  expect(rows).toEqual([{ urls: ['old-photo'], deferred: true }]);
  expect(await getPendingMediaCleanupJobs()).toEqual([]);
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
  const [job] = await getPendingMediaCleanupJobs();
  expect(String(job.id)).toBe(String(id));
  expect(job.urls).toEqual(['https://photos.example/autos/new.webp']);
});

it('busca marca, transmisión y equipamiento con datos controlados', async () => {
  await pool.query("INSERT INTO configuracion (clave, valor) VALUES ('usd_to_ars_rate','1200'),('catalog_version','1')");
  await pool.query(`INSERT INTO autos (marca, modelo, descripcion, transmision, precio, fotos) VALUES
    ('Renault','Koleos CVT','Caja automática CVT','Automática',30000,ARRAY['renault-photo']),
    ('Toyota','Corolla','Tapizado de cuero','Manual',20000,ARRAY['toyota-photo']),
    ('Ford','Ka','Cinco puertas','Manual',10000,ARRAY['ford-photo'])`);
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

it('la consulta local coincide con SQL en búsquedas, monedas, tipos, orden y páginas', async () => {
  const { selectCatalog } = await import('../../src/lib/catalogQuery.js');
  await pool.query("INSERT INTO configuracion (clave,valor) VALUES ('usd_to_ars_rate','1200')");
  await pool.query(`INSERT INTO autos (marca,modelo,descripcion,transmision,precio,precio_ars,anio,estado,tipo_vehiculo,kilometros,fotos) VALUES
    ('Renault','Koleos CVT','Caja automática CVT','Automática',30000,NULL,2024,'Usado','auto',40000,ARRAY['r']),
    ('Toyota','Corolla','Tapizado de cuero','Manual',20000,NULL,2023,'Usado','auto',20000,ARRAY['t']),
    ('Ford','Ka MT','Cinco puertas','Manual',NULL,12000000,2020,'Usado','auto',50000,ARRAY['f']),
    ('Honda','Wave','Moto urbana','Manual',1500,NULL,2026,'Nuevo','moto',0,ARRAY['h'])`);
  for (const admin of [false, true]) {
    const snapshot: CatalogPage = JSON.parse(JSON.stringify(await getPaginatedCatalog({ pageSize: 100 }, admin)));
    for (const query of ['', 'renault cvt', 'caja automática', 'Toyota cuero', 'mecánica', '0']) {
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
