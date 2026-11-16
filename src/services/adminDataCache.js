import { getAdminSession } from '../lib/adminAuth.js';

// Datos privados sólo en memoria, aislados por sesión. Nunca local/sessionStorage.
const entries = new Map();
let sessionToken = null;
const MAX_ENTRIES = 100;

function currentSession() {
  const token = getAdminSession()?.token ?? null;
  if (token !== sessionToken) {
    entries.clear();
    sessionToken = token;
  }
  return token;
}

export function invalidateAdminData(prefix = '') {
  for (const key of entries.keys()) if (key.startsWith(prefix)) entries.delete(key);
}

export function getCachedAdminData(key) {
  if (!currentSession()) return null;
  const entry = entries.get(key);
  return entry && entry.expiresAt > Date.now() ? structuredClone(entry.value) : null;
}

export function setCachedAdminData(key, value, ttlMs = 60_000) {
  if (currentSession()) entries.set(key, { value: structuredClone(value), expiresAt: Date.now() + ttlMs, promise: null });
}

export async function readAdminData(key, load, { ttlMs = 60_000, force = false } = {}) {
  const token = currentSession();
  // El servidor sigue autenticando las lecturas; sin sesión nunca retener datos.
  if (!token) return load();
  const previous = entries.get(key);
  if (previous?.promise) return structuredClone(await previous.promise);
  if (!force && previous?.expiresAt > Date.now()) return structuredClone(previous.value);
  const entry = { value: null, expiresAt: 0, promise: null };
  const request = (async () => {
    try {
      const value = await Promise.resolve().then(load);
      if (currentSession() !== token) throw new Error('La sesión administrativa cambió.');
      if (entries.get(key) !== entry) return readAdminData(key, load, { ttlMs });
      entry.value = structuredClone(value);
      entry.expiresAt = Date.now() + ttlMs;
      return value;
    } catch (error) {
      if (entries.get(key) === entry) entries.delete(key);
      throw error;
    } finally {
      entry.promise = null;
    }
  })();
  entry.promise = request;
  entries.set(key, entry);
  // Nunca desalojar trabajo en vuelo: se conserva la deduplicación.
  for (const [candidate, cached] of entries) {
    if (entries.size <= MAX_ENTRIES) break;
    if (!cached.promise) entries.delete(candidate);
  }
  return structuredClone(await request);
}

if (typeof window !== 'undefined') {
  window.addEventListener('centronea_admin_auth', () => { entries.clear(); sessionToken = null; });
  window.addEventListener('storage', event => {
    if (event.key === 'centronea_admin_inventory_change') {
      for (const prefix of ['inventory:', 'detail:', 'analytics:day:', 'image:']) invalidateAdminData(prefix);
    }
  });
}
