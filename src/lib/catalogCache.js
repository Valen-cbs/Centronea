import { compareCatalogVersions, isCatalogVersionBehind } from './catalogRevision.js';

const KEY = 'centronea_default_catalog_cache_v3';
export const CATALOG_VERSION_STORAGE_KEY = 'centronea_catalog_version';
export const CATALOG_PRICING_VERSION_STORAGE_KEY = 'centronea_catalog_pricing_version';
export const CATALOG_CHANGED_EVENT = 'centronea:catalog-version-changed';
const VERSION_KEY = CATALOG_VERSION_STORAGE_KEY;
const MAX_AGE_MS = 86_400_000; // 24 horas de retención para render instantáneo SWR

function getAvailableStorages() {
  if (typeof window === 'undefined') return [];
  const storages = [];
  try {
    if (window.localStorage) storages.push(window.localStorage);
  } catch {}
  try {
    if (window.sessionStorage) storages.push(window.sessionStorage);
  } catch {}
  return storages;
}

export function getStoredCatalogVersion() {
  const storages = getAvailableStorages();
  let latest = null;
  for (const storage of storages) {
    try {
      const v = storage.getItem(VERSION_KEY);
      if (v && (!latest || compareCatalogVersions(v, latest) > 0)) latest = String(v);
    } catch {}
  }
  return latest;
}

export function saveCatalogVersion(version, { notify = true } = {}) {
  if (version == null) return;
  const str = String(version);
  const current = getStoredCatalogVersion();
  if (current === str || (current && compareCatalogVersions(str, current) < 0)) {
    return;
  }
  const storages = getAvailableStorages();
  for (const storage of storages) {
    try {
      storage.setItem(VERSION_KEY, str);
    } catch {}
  }
  if (notify && typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
    try {
      window.dispatchEvent(new CustomEvent(CATALOG_CHANGED_EVENT, { detail: { version: str } }));
    } catch {}
  }
}

export function readCatalogSnapshot(maxAge = MAX_AGE_MS) {
  const storages = getAvailableStorages();
  const currentVersion = getStoredCatalogVersion();
  for (const storage of storages) {
    try {
      const raw = storage.getItem(KEY);
      if (!raw) continue;
      const data = JSON.parse(raw);
      if (
        data &&
        Array.isArray(data.data) &&
        Number.isFinite(data.total) &&
        (!maxAge || Date.now() - data.timestamp < maxAge)
      ) {
        if (data.version && isCatalogVersionBehind(data.version, currentVersion)) {
          continue;
        }
        return data;
      }
    } catch {
      // Ignorar entradas corruptas y probar el siguiente almacenamiento
    }
  }
  return null;
}

export function saveCatalogSnapshot(data, total, version = null, exchangeRate = null) {
  if (!Array.isArray(data) || !Number.isFinite(total)) return;
  // Una respuesta vieja del CDN no puede convertirse en nueva por conocer la
  // revisión de /config. El snapshot conserva únicamente su versión de origen.
  if (isCatalogVersionBehind(version, getStoredCatalogVersion())) return;
  const payload = JSON.stringify({ data, total, version, exchangeRate, timestamp: Date.now() });
  const storages = getAvailableStorages();
  for (const storage of storages) {
    try {
      let previous = null;
      try { previous = JSON.parse(storage.getItem(KEY)); } catch {}
      if (previous?.version && isCatalogVersionBehind(version, previous.version)) continue;
      storage.setItem(KEY, payload);
    } catch {
      /* Manejo silencioso en caso de quota excedida o storage deshabilitado */
    }
  }
}

export function clearCatalogSnapshot() {
  const storages = getAvailableStorages();
  for (const storage of storages) {
    try {
      storage.removeItem(KEY);
    } catch {
      /* Optional cleanup */
    }
  }
}

// -------------------------------------------------------------
// Caché de detalle de vehículo individual (memoria + sessionStorage)
// -------------------------------------------------------------
const detailMemoryCache = new Map();
const DETAIL_TTL_MS = 300_000;
const DETAIL_PREFIX = 'centronea_auto_detail_';
const MAX_DETAILS = 100;

export function clearAutoDetailCache() {
  detailMemoryCache.clear();
  if (typeof window !== 'undefined') {
    try {
      Object.keys(sessionStorage).forEach((key) => {
        if (key.startsWith(DETAIL_PREFIX)) sessionStorage.removeItem(key);
      });
    } catch {}
  }
}

export function getCachedDetail(targetId, revision) {
  if (!targetId) return null;
  const strId = String(targetId);
  let entry = detailMemoryCache.get(strId);
  try {
    if (!entry) entry = JSON.parse(sessionStorage.getItem(`${DETAIL_PREFIX}${strId}`));
  } catch {}
  if (entry?.row && String(entry.row.id) === strId &&
      Date.now() - entry.timestamp < DETAIL_TTL_MS &&
      (revision == null || String(entry.row.revision) === String(revision))) {
    detailMemoryCache.set(strId, entry);
    return entry.row;
  }
  detailMemoryCache.delete(strId);
  try { sessionStorage.removeItem(`${DETAIL_PREFIX}${strId}`); } catch {}
  return null;
}

export function saveCachedDetail(targetId, row) {
  if (!targetId || !row) return;
  const strId = String(targetId);
  const entry = { row, timestamp: Date.now() };
  detailMemoryCache.set(strId, entry);
  if (detailMemoryCache.size > MAX_DETAILS) {
    const oldest = detailMemoryCache.keys().next().value;
    detailMemoryCache.delete(oldest);
    try { sessionStorage.removeItem(`${DETAIL_PREFIX}${oldest}`); } catch {}
  }
  try {
    sessionStorage.setItem(`${DETAIL_PREFIX}${strId}`, JSON.stringify(entry));
  } catch {}
}


