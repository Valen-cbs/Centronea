import { getAdminSession } from '../lib/adminAuth.js';
import { createMemoryReadCache } from '../lib/memoryReadCache.js';
import { readAdminInventoryChange } from './adminInventoryEvents.js';
import type { CacheMetadata, CachePeekOptions, CacheReadOptions } from '../lib/readCache.js';

export type AdminReadOptions<Value = unknown> = CacheReadOptions<Value>;
export interface AdminReadCache {
  peek<Value>(key: string, accept?: (value: Value) => boolean, options?: CachePeekOptions): Value | null;
  inspect<Value, Result extends CacheMetadata>(key: string, select: (value: Readonly<Value>) => Result | null,
    accept?: (value: Value) => boolean, options?: CachePeekOptions): Result | null;
  joinPending<Value>(key: string): Promise<Value> | null;
  read<Value>(key: string, load: () => Promise<Value>, options?: AdminReadOptions<Value>): Promise<Value>;
  invalidate(prefix?: string): void;
}

let authGeneration = 0;
const ADMIN_SESSION_AGE_MS = 12 * 60 * 60_000;
export function getAdminDataScope() {
  const session = getAdminSession();
  if (!session || (session.loggedAt && Date.now() >= Date.parse(session.loggedAt) + ADMIN_SESSION_AGE_MS)) return null;
  return JSON.stringify([authGeneration, session.token, session.loggedAt]);
}

// Los datos privados sólo viven en memoria y nunca se comparten entre sesiones.
const cache = createMemoryReadCache<unknown>({ maxEntries: 100, ttlMs: 60_000, staleMs: ADMIN_SESSION_AGE_MS,
  copy: structuredClone, getScope: getAdminDataScope });

export const invalidateAdminData = cache.invalidate;

export function getCachedAdminData<Value = unknown>(
  key: string, accept?: (value: Value) => boolean, options?: CachePeekOptions,
): Value | null {
  return cache.peek(key, accept as CacheReadOptions<unknown>['accept'], options) as Value | null;
}

export const setCachedAdminData = (key: string, value: unknown, ttlMs?: number) => cache.set(key, value, ttlMs);

export function readAdminData<Value>(key: string, load: () => Promise<Value>, options?: AdminReadOptions<Value>): Promise<Value> {
  return cache.read(key, load, options as CacheReadOptions<unknown>) as Promise<Value>;
}

export const adminReadCache: AdminReadCache = {
  peek: getCachedAdminData,
  inspect: <Value, Result extends CacheMetadata>(key: string, select: (value: Readonly<Value>) => Result | null,
    accept?: (value: Value) => boolean, options?: CachePeekOptions) =>
    cache.inspect(key, value => select(value as Readonly<Value>), accept as CacheReadOptions<unknown>['accept'], options),
  joinPending: <Value>(key: string) => cache.joinPending(key) as Promise<Value> | null,
  read: readAdminData,
  invalidate: invalidateAdminData,
};

if (typeof window !== 'undefined') {
  window.addEventListener('centronea_admin_auth', () => { authGeneration++; invalidateAdminData(); });
  window.addEventListener('storage', event => {
    const change = readAdminInventoryChange(event);
    if (change) {
      invalidateAdminData('inventory:');
      invalidateAdminData('analytics:day:');
      if (change.id == null) invalidateAdminData('detail:');
      else cache.delete(`detail:${change.id}`);
    }
  });
}
