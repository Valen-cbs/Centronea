import { createHash } from 'node:crypto';
import { HttpError } from './httpError.js';

const MAX_LOCAL_TTL_MS = 120_000;
const MAX_LOCAL_ENTRIES = 500;
const localEntries = new Map();
const localVersions = new Map();
const inFlight = new Map();

function compactKey(value) {
  return createHash('sha256').update(value).digest('base64url').slice(0, 32);
}

function pruneLocal(now = Date.now()) {
  for (const [key, entry] of localEntries) {
    if (entry.expiresAt <= now) localEntries.delete(key);
  }
  while (localEntries.size >= MAX_LOCAL_ENTRIES) {
    localEntries.delete(localEntries.keys().next().value);
  }
}

function getVersion(namespace) {
  return localVersions.get(namespace) || 1;
}

/**
 * Caché acotada en memoria por instancia. Deduplica peticiones concurrentes
 * idénticas y mantiene los resultados calientes hasta 60-120 segundos.
 * La base de datos sigue siendo la fuente de verdad; el Edge CDN de Vercel
 * (s-maxage) cubre la caché compartida entre instancias.
 */
export async function rememberData(namespace, keyParts, producer, { ttlSeconds = 60 } = {}) {
  const version = getVersion(namespace);
  const identity = `${namespace}:${version}:${compactKey(JSON.stringify(keyParts))}`;
  const now = Date.now();
  const local = localEntries.get(identity);
  if (local?.expiresAt > now) return structuredClone(local.value);
  if (inFlight.has(identity)) return structuredClone(await inFlight.get(identity));
  if (inFlight.size >= 100) throw new HttpError(503, 'El servicio está temporalmente ocupado.');

  const request = (async () => {
    const value = await producer();
    // No devolver ni guardar una lectura que terminó después de invalidarse.
    if (getVersion(namespace) !== version) {
      return rememberData(namespace, keyParts, producer, { ttlSeconds });
    }
    const completedAt = Date.now();
    pruneLocal(completedAt);
    const ttlMs = Math.max(1000, Math.min(ttlSeconds * 1000, MAX_LOCAL_TTL_MS));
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
export function invalidateData(namespace) {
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
