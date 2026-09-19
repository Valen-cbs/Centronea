import { createHash } from 'node:crypto';
import { Redis } from '@upstash/redis';

const LOCAL_TTL_MS = 15_000;
const MAX_LOCAL_ENTRIES = 500;
const localEntries = new Map();
const localVersions = new Map();
const inFlight = new Map();
let redisClient;

function getRedis() {
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token) return null;
  if (!redisClient) redisClient = new Redis({ url, token });
  return redisClient;
}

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

async function getVersion(namespace) {
  const redis = getRedis();
  if (!redis) return localVersions.get(namespace) || 1;
  const key = `centronea:data:${namespace}:version`;
  const current = Number(await redis.get(key));
  if (Number.isFinite(current) && current > 0) return current;
  await redis.set(key, 1, { nx: true });
  return Number(await redis.get(key)) || 1;
}

/**
 * Caché acotada y versionada. Redis comparte resultados entre instancias; el
 * respaldo local reduce consultas en una instancia de desarrollo o durante una
 * indisponibilidad de caché. La base de datos sigue siendo la fuente de verdad.
 */
export async function rememberData(namespace, keyParts, producer, { ttlSeconds = 15 } = {}) {
  let version;
  try {
    version = await getVersion(namespace);
  } catch (error) {
    console.warn('[data cache] Redis no disponible, se usa caché local:', error.message);
    version = localVersions.get(namespace) || 1;
  }
  const identity = `${namespace}:${version}:${compactKey(JSON.stringify(keyParts))}`;
  const now = Date.now();
  const local = localEntries.get(identity);
  if (local?.expiresAt > now) return structuredClone(local.value);
  if (inFlight.has(identity)) return structuredClone(await inFlight.get(identity));

  const request = (async () => {
    const redis = getRedis();
    if (redis) {
      try {
        const remote = await redis.get(`centronea:data:${identity}`);
        if (remote !== null && remote !== undefined) {
          localEntries.set(identity, { value: remote, expiresAt: now + Math.min(ttlSeconds * 1000, LOCAL_TTL_MS) });
          return remote;
        }
      } catch (error) {
        console.warn('[data cache] Falló lectura Redis:', error.message);
      }
    }

    const value = await producer();
    pruneLocal(now);
    localEntries.set(identity, { value, expiresAt: now + Math.min(ttlSeconds * 1000, LOCAL_TTL_MS) });
    if (redis) {
      try {
        await redis.set(`centronea:data:${identity}`, value, { ex: ttlSeconds });
      } catch (error) {
        console.warn('[data cache] Falló escritura Redis:', error.message);
      }
    }
    return value;
  })();
  inFlight.set(identity, request);
  try {
    return structuredClone(await request);
  } finally {
    if (inFlight.get(identity) === request) inFlight.delete(identity);
  }
}

/** Invalida todas las variantes de un recurso mediante una versión compartida. */
export async function invalidateData(namespace) {
  const nextLocalVersion = (localVersions.get(namespace) || 1) + 1;
  localVersions.set(namespace, nextLocalVersion);
  for (const key of localEntries.keys()) if (key.startsWith(`${namespace}:`)) localEntries.delete(key);
  const redis = getRedis();
  if (!redis) return { shared: false };
  try {
    await redis.incr(`centronea:data:${namespace}:version`);
    return { shared: true };
  } catch (error) {
    console.error('[data cache] No se pudo invalidar Redis:', error.message);
    return { shared: false };
  }
}

export function resetDataCacheForTests() {
  localEntries.clear();
  localVersions.clear();
  inFlight.clear();
  redisClient = undefined;
}
