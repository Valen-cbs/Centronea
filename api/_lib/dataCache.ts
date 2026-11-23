import { createHash } from 'node:crypto';
import { HttpError } from './httpError.ts';

const MAX_LOCAL_TTL_MS = 120_000;
const MAX_LOCAL_ENTRIES = 500;
const localEntries = new Map<string, { value: unknown; expiresAt: number }>();
const localVersions = new Map<string, number>();
const inFlight = new Map<string, Promise<unknown>>();

function compactKey(value: string) {
  return createHash('sha256').update(value).digest('base64url').slice(0, 32);
}

function pruneLocal(now = Date.now()) {
  for (const [key, entry] of localEntries) {
    if (entry.expiresAt <= now) localEntries.delete(key);
  }
  while (localEntries.size >= MAX_LOCAL_ENTRIES) {
    const oldest = localEntries.keys().next().value;
    if (oldest === undefined) break;
    localEntries.delete(oldest);
  }
}

function getVersion(namespace: string) {
  return localVersions.get(namespace) || 1;
}

/**
 * Caché acotada en memoria por instancia. Deduplica peticiones concurrentes
 * idénticas y mantiene los resultados calientes hasta 60-120 segundos.
 * La base de datos sigue siendo la fuente de verdad; el Edge CDN de Vercel
 * (s-maxage) cubre la caché compartida entre instancias.
 */
export async function rememberData<Value>(
  namespace: string,
  keyParts: unknown,
  producer: () => Promise<Value> | Value,
  { ttlSeconds = 60 }: { ttlSeconds?: number | ((value: Value) => number) } = {},
): Promise<Value> {
  const version = getVersion(namespace);
  const identity = `${namespace}:${version}:${compactKey(JSON.stringify(keyParts))}`;
  const now = Date.now();
  const local = localEntries.get(identity);
  if (local && local.expiresAt > now) return structuredClone(local.value as Value);
  const pending = inFlight.get(identity);
  if (pending) return structuredClone(await pending as Value);
  if (inFlight.size >= 100) throw new HttpError(503, 'El servicio está temporalmente ocupado.');

  const request: Promise<Value> = (async () => {
    const value = await producer();
    // No devolver ni guardar una lectura que terminó después de invalidarse.
    if (getVersion(namespace) !== version) {
      return rememberData(namespace, keyParts, producer, { ttlSeconds });
    }
    const completedAt = Date.now();
    const lifetime = typeof ttlSeconds === 'function' ? ttlSeconds(value) : ttlSeconds;
    if (lifetime <= 0) return value;
    pruneLocal(completedAt);
    const ttlMs = Math.max(1000, Math.min(lifetime * 1000, MAX_LOCAL_TTL_MS));
    localEntries.set(identity, { value, expiresAt: completedAt + ttlMs });
    return value;
  })();

  inFlight.set(identity, request);
  try {
    return structuredClone(await request);
  } finally {
    if (inFlight.get(identity) === request) inFlight.delete(identity);
  }
}

/** Invalida todas las variantes de un namespace bumpeando su versión local. */
export function invalidateData(namespace: string) {
  localVersions.set(namespace, (localVersions.get(namespace) || 1) + 1);
  for (const key of localEntries.keys()) {
    if (key.startsWith(`${namespace}:`)) localEntries.delete(key);
  }
}

export function resetDataCacheForTests() {
  localEntries.clear();
  localVersions.clear();
  inFlight.clear();
}
