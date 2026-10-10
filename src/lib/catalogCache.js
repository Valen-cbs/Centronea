const KEY = 'centronea_default_catalog_cache_v3';
const VERSION_KEY = 'centronea_catalog_version';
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
  for (const storage of storages) {
    try {
      const v = storage.getItem(VERSION_KEY);
      if (v) return String(v);
    } catch {}
  }
  return null;
}

export function saveCatalogVersion(version) {
  if (!version) return;
  const str = String(version);
  const current = getStoredCatalogVersion();
  if (current === str || (current && Number(str) < Number(current))) {
    return;
  }
  const storages = getAvailableStorages();
  for (const storage of storages) {
    try {
      storage.setItem(VERSION_KEY, str);
    } catch {}
  }
  if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
    try {
      window.dispatchEvent(new CustomEvent('centronea:catalog-version-changed', { detail: { version: str } }));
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
        if (data.version && currentVersion && data.version !== currentVersion) {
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

export function saveCatalogSnapshot(data, total, version = null) {
  if (!Array.isArray(data) || !Number.isFinite(total)) return;
  const activeVersion = version || getStoredCatalogVersion();
  const payload = JSON.stringify({ data, total, version: activeVersion, timestamp: Date.now() });
  const storages = getAvailableStorages();
  for (const storage of storages) {
    try {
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

export function clearAutoDetailCache() {
  detailMemoryCache.clear();
  if (typeof window !== 'undefined') {
    try {
      Object.keys(sessionStorage).forEach((key) => {
        if (key.startsWith('centronea_auto_detail_')) sessionStorage.removeItem(key);
      });
    } catch {}
  }
}

export function getCachedDetail(targetId) {
  if (!targetId) return null;
  const strId = String(targetId);
  if (detailMemoryCache.has(strId)) {
    return detailMemoryCache.get(strId);
  }
  try {
    const raw = sessionStorage.getItem(`centronea_auto_detail_${strId}`);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && String(parsed.id) === strId) {
        detailMemoryCache.set(strId, parsed);
        return parsed;
      }
    }
  } catch {}
  return null;
}

export function saveCachedDetail(targetId, row) {
  if (!targetId || !row) return;
  const strId = String(targetId);
  detailMemoryCache.set(strId, row);
  try {
    sessionStorage.setItem(`centronea_auto_detail_${strId}`, JSON.stringify(row));
  } catch {}
}


