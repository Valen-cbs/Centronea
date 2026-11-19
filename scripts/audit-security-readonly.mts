// Sólo SELECT y GET anónimos. Nunca imprime conexiones, credenciales ni filas.
import { config } from 'dotenv';
import { neon } from '@neondatabase/serverless';
import { PUBLIC_AUTO_FIELDS } from '../shared/publicAuto.ts';
import { assertServerOnlySecrets } from './security-env.mts';

type PublicCar = Record<string, unknown> & { id?: string };
type CatalogResponse = { data?: PublicCar[]; catalogData?: PublicCar[] };
type ConfigResponse = Record<string, unknown> & { centronea_carousel_config?: string };
type CarouselResponse = Record<string, PublicCar[] | undefined>;
type TableMetadata = { name: string; rls: boolean; owner: boolean; public_grants: string[] };

config({ quiet: true });
try {
  assertServerOnlySecrets(process.env);
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) throw new Error('DATABASE_URL no configurada');
  const sql = neon(databaseUrl);
  const [role] = await sql`SELECT rolbypassrls, rolcreaterole, rolcreatedb FROM pg_roles WHERE rolname = current_user`;
  const tables = await sql`
    SELECT c.relname AS name, c.relrowsecurity AS rls,
      c.relowner = (SELECT oid FROM pg_roles WHERE rolname = current_user) AS owner,
      COALESCE((SELECT array_agg(a.privilege_type) FROM aclexplode(COALESCE(c.relacl, acldefault('r', c.relowner))) a
        WHERE a.grantee = 0), ARRAY[]::text[]) AS public_grants
    FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND c.relkind = 'r'
      AND c.relname IN ('autos', 'configuracion', 'chat_logs', 'media_cleanup_jobs', 'flyer_analysis_jobs')
    ORDER BY c.relname
  ` as TableMetadata[];
  const origin = new URL(process.env.SECURITY_AUDIT_ORIGIN || 'https://centronea.com');
  if (origin.protocol !== 'https:' || origin.username || origin.password || origin.pathname !== '/' || origin.search || origin.hash) {
    throw new Error('Invalid audit origin');
  }
  const allowed = new Set<string>(PUBLIC_AUTO_FIELDS);
  const unexpected = (car: PublicCar) => Object.keys(car).filter(key => !allowed.has(key));
  async function read<Body>(path: string) {
    const response = await fetch(new URL(path, origin), { signal: AbortSignal.timeout(15000), redirect: 'error' });
    if (!response.ok) throw new Error('Public endpoint unavailable');
    return { response, body: await response.json() as Body };
  }
  const [catalog, settings] = await Promise.all([read<CatalogResponse>('/api/autos'), read<ConfigResponse>('/api/config')]);
  const rows = [...(catalog.body.data || []), ...(catalog.body.catalogData || [])];
  const leakedCarFields = new Set(rows.flatMap(unexpected));
  let detailChecked = false;
  const id = rows[0]?.id;
  if (id && /^[0-9a-f-]{36}$/i.test(id)) {
    const detail = await read<PublicCar>(`/api/autos/${id}`);
    unexpected(detail.body).forEach(key => leakedCarFields.add(key));
    detailChecked = true;
  }
  const publicConfigKeys = new Set(['usd_to_ars_rate', 'centronea_carousel_config', 'whatsapp_phone', 'catalog_version']);
  const leakedConfigKeys = Object.keys(settings.body).filter(key => !publicConfigKeys.has(key));
  const carousel = JSON.parse(settings.body.centronea_carousel_config || '{}') as CarouselResponse;
  for (const key of ['initialCars', 'cycle1Cars', 'cycle2Cars', 'cycle3Cars']) {
    const cars = carousel[key];
    for (const car of Array.isArray(cars) ? cars : []) unexpected(car).forEach(field => leakedCarFields.add(field));
  }
  console.log(JSON.stringify({
    database: { role, tables },
    localEnvironment: { publicSecrets: false, strongAdminPassword: (process.env.ADMIN_PASSWORD || '').length >= 16,
      sharedLogin: Boolean(process.env.LOGIN_REDIS_REST_URL && process.env.LOGIN_REDIS_REST_TOKEN),
      sharedApiLimits: Boolean((process.env.RATE_LIMIT_REDIS_REST_URL && process.env.RATE_LIMIT_REDIS_REST_TOKEN) ||
        (process.env.LOGIN_REDIS_REST_URL && process.env.LOGIN_REDIS_REST_TOKEN)) },
    deployedPublicApi: { origin: origin.origin, detailChecked, leakedCarFields: [...leakedCarFields], leakedConfigKeys,
      catalogCacheControl: catalog.response.headers.get('cache-control'),
      contentTypeProtection: catalog.response.headers.get('x-content-type-options') },
    note: 'Metadatos de la base configurada y GET públicos del despliegue; no verifica paneles, backups ni historial de ataques.',
  }, null, 2));
  if (leakedCarFields.size || leakedConfigKeys.length || tables.some(table => table.public_grants.length)) process.exitCode = 1;
} catch (error) {
  console.error('Auditoría de lectura incompleta:', error instanceof Error ? error.name : 'Error');
  process.exitCode = 1;
}
