import { compareCatalogVersions, isCatalogVersionBehind } from './catalogRevision.js';
import { isCatalogPage, isVehicleRow } from './catalogPayload.js';
import type {
  CatalogVersion, NumericInput, PublicCatalogSnapshot, PublicVehicleRow, VehicleId, VehicleRevision,
} from '../types/catalog.js';

const KEY = 'centronea_default_catalog_cache_v3';
export const CATALOG_VERSION_STORAGE_KEY = 'centronea_catalog_version';
export const CATALOG_PRICING_VERSION_STORAGE_KEY = 'centronea_catalog_pricing_version';
export const CATALOG_CHANGED_EVENT = 'centronea:catalog-version-changed';
const VERSION_KEY = CATALOG_VERSION_STORAGE_KEY;
const MAX_AGE_MS = 86_400_000; // 24 horas de retención para render instantáneo SWR

function getAvailableStorages(): Storage[] {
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
  let latest: string | null = null;
  for (const storage of storages) {
    try {
      const v = storage.getItem(VERSION_KEY);
      if (v && (!latest || compareCatalogVersions(v, latest) > 0)) latest = String(v);
    } catch {}
  }
  return latest;
}

export function saveCatalogVersion(version: CatalogVersion | null | undefined, { notify = true } = {}) {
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

export function readCatalogSnapshot(maxAge = MAX_AGE_MS): PublicCatalogSnapshot | null {
  const storages = getAvailableStorages();
  const currentVersion = getStoredCatalogVersion();
  for (const storage of storages) {
    try {
      const raw = storage.getItem(KEY);
      if (!raw) continue;
      const data: unknown = JSON.parse(raw);
      if (
        isCatalogPage(data) && 'timestamp' in data && typeof data.timestamp === 'number' &&
        (!maxAge || Date.now() - data.timestamp < maxAge)
      ) {
        if (data.version && isCatalogVersionBehind(data.version, currentVersion)) {
          continue;
        }
        return { ...data, timestamp: data.timestamp };
      }
    } catch {
      // Ignorar entradas corruptas y probar el siguiente almacenamiento
    }
  }
  return null;
}

export function saveCatalogSnapshot(
  data: PublicVehicleRow[],
  total: number,
  version: CatalogVersion | null = null,
  exchangeRate: NumericInput = null,
) {
  if (!Array.isArray(data) || !Number.isFinite(total)) return;
  // Una respuesta vieja del CDN no puede convertirse en nueva por conocer la
  // revisión de /config. El snapshot conserva únicamente su versión de origen.
  if (isCatalogVersionBehind(version, getStoredCatalogVersion())) return;
  const payload = JSON.stringify({ data, total, version, exchangeRate, timestamp: Date.now() });
  const storages = getAvailableStorages();
  for (const storage of storages) {
    try {
      const raw = storage.getItem(KEY);
      let previous: unknown = null;
      try { if (raw) previous = JSON.parse(raw); } catch {}
      if (isCatalogPage(previous) && previous.version && isCatalogVersionBehind(version, previous.version)) continue;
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
interface DetailEntry {
  row: PublicVehicleRow;
  timestamp: number;
}

const detailMemoryCache = new Map<string, DetailEntry>();
const DETAIL_TTL_MS = 300_000;
const DETAIL_PREFIX = 'centronea_auto_detail_';
const MAX_DETAILS = 100;

export function clearAutoDetailCache(id?: VehicleId | null) {
  if (id != null) {
    detailMemoryCache.delete(String(id));
    try { sessionStorage.removeItem(`${DETAIL_PREFIX}${id}`); } catch {}
    return;
  }
  detailMemoryCache.clear();
  if (typeof window !== 'undefined') {
    try {
      Object.keys(sessionStorage).forEach((key) => {
        if (key.startsWith(DETAIL_PREFIX)) sessionStorage.removeItem(key);
      });
    } catch {}
  }
}

export function getCachedDetail(targetId: VehicleId | null | undefined, revision?: VehicleRevision | null): PublicVehicleRow | null {
  if (!targetId) return null;
  const strId = String(targetId);
  let entry = detailMemoryCache.get(strId);
  try {
    if (!entry) {
      const raw = sessionStorage.getItem(`${DETAIL_PREFIX}${strId}`);
      const stored: unknown = raw ? JSON.parse(raw) : null;
      if (typeof stored === 'object' && stored !== null && 'row' in stored && isVehicleRow(stored.row) &&
          'timestamp' in stored && typeof stored.timestamp === 'number') {
        entry = { row: stored.row, timestamp: stored.timestamp };
      }
    }
  } catch {}
  if (entry?.row && String(entry.row.id) === strId &&
      Date.now() - entry.timestamp < DETAIL_TTL_MS) {
    if (revision == null || String(entry.row.revision) === String(revision)) {
      detailMemoryCache.set(strId, entry);
      return entry.row;
    }
    // Una tarjeta anterior al detalle cacheado no invalida la ficha vigente.
    if (isCatalogVersionBehind(revision, entry.row.revision)) return null;
  }
  detailMemoryCache.delete(strId);
  try { sessionStorage.removeItem(`${DETAIL_PREFIX}${strId}`); } catch {}
  return null;
}

export function saveCachedDetail(targetId: VehicleId | null | undefined, row: PublicVehicleRow | null | undefined) {
  if (!targetId || !row) return;
  const strId = String(targetId);
  const entry = { row, timestamp: Date.now() };
  detailMemoryCache.set(strId, entry);
  const oldest = detailMemoryCache.keys().next().value;
  if (detailMemoryCache.size > MAX_DETAILS && oldest !== undefined) {
    detailMemoryCache.delete(oldest);
    try { sessionStorage.removeItem(`${DETAIL_PREFIX}${oldest}`); } catch {}
  }
  try {
    sessionStorage.setItem(`${DETAIL_PREFIX}${strId}`, JSON.stringify(entry));
  } catch {}
}


