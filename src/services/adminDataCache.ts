import { getAdminSession } from '../lib/adminAuth.js';
import { createMemoryReadCache } from '../lib/memoryReadCache.js';
import type { CacheReadOptions } from '../lib/readCache.js';

export type AdminReadOptions<Value = unknown> = CacheReadOptions<Value>;

let authGeneration = 0;
// Los datos privados sólo viven en memoria y nunca se comparten entre sesiones.
const cache = createMemoryReadCache<unknown>({ maxEntries: 100, ttlMs: 60_000, copy: structuredClone,
  getScope: () => {
    const session = getAdminSession();
    return session ? JSON.stringify([authGeneration, session.token, session.loggedAt]) : null;
  },
});

export const invalidateAdminData = cache.invalidate;

export function getCachedAdminData<Value = unknown>(key: string, accept?: (value: Value) => boolean): Value | null {
  return cache.peek(key, accept as CacheReadOptions<unknown>['accept']) as Value | null;
}

export const setCachedAdminData = (key: string, value: unknown, ttlMs?: number) => cache.set(key, value, ttlMs);

export function readAdminData<Value>(key: string, load: () => Promise<Value>, options?: AdminReadOptions<Value>): Promise<Value> {
  return cache.read(key, load, options as CacheReadOptions<unknown>) as Promise<Value>;
}

if (typeof window !== 'undefined') {
  window.addEventListener('centronea_admin_auth', () => { authGeneration++; invalidateAdminData(); });
  window.addEventListener('storage', event => {
    if (event.key === 'centronea_admin_inventory_change') {
      for (const prefix of ['inventory:', 'detail:', 'analytics:day:']) invalidateAdminData(prefix);
    }
  });
}
