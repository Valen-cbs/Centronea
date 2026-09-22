const KEY = 'centronea_default_catalog_cache_v3';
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

export function readCatalogSnapshot(maxAge = MAX_AGE_MS) {
  const storages = getAvailableStorages();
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
        return data;
      }
    } catch {
      // Ignorar entradas corruptas y probar el siguiente almacenamiento
    }
  }
  return null;
}

export function saveCatalogSnapshot(data, total) {
  if (!Array.isArray(data) || !Number.isFinite(total)) return;
  const payload = JSON.stringify({ data, total, timestamp: Date.now() });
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

