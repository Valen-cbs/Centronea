const KEY = 'centronea_default_catalog_cache_v3';
const MAX_AGE_MS = 300_000; // 5 minutos (era 60s)
export function readCatalogSnapshot() {
  if (typeof window === 'undefined') return null;
  try {
    const data = JSON.parse(window.sessionStorage.getItem(KEY));
    return data && Array.isArray(data.data) && Number.isFinite(data.total) && Date.now() - data.timestamp < MAX_AGE_MS ? data : null;
  } catch { return null; }
}
export function saveCatalogSnapshot(data, total) {
  try { window.sessionStorage.setItem(KEY, JSON.stringify({ data, total, timestamp: Date.now() })); } catch { /* Optional snapshot. */ }
}
export function clearCatalogSnapshot() {
  try { window.sessionStorage.removeItem(KEY); } catch { /* Optional snapshot. */ }
}
