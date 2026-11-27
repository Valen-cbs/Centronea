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
    if (window.sessionStorage && window.sessionStorage !== storages[0]) storages.push(window.sessionStorage);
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

export function readCatalogSnapshot(maxAge = MAX_AGE_MS, { allowStale = false } = {}): PublicCatalogSnapshot | null {
  const storages = getAvailableStorages();
  const currentVersion = allowStale ? null : getStoredCatalogVersion();
  let latest: PublicCatalogSnapshot | null = null;
  for (const storage of storages) {
    try {
      const raw = storage.getItem(KEY);
      if (!raw) continue;
      const data: unknown = JSON.parse(raw);
      if (
        isCatalogPage(data) && data.data.length === data.total &&
        'timestamp' in data && typeof data.timestamp === 'number' &&
        (!maxAge || Date.now() - data.timestamp < maxAge)
      ) {
        if (data.version && isCatalogVersionBehind(data.version, currentVersion)) {
          continue;
        }
        const older = isCatalogVersionBehind(data.version, latest?.version);
        const newer = isCatalogVersionBehind(latest?.version, data.version);
        const snapshot = data as PublicCatalogSnapshot;
        const latestWrite = latest?.writtenAt ?? 0;
        if (!latest || newer || (!older && (snapshot.timestamp > latest.timestamp ||
            (snapshot.timestamp === latest.timestamp && (snapshot.writtenAt ?? 0) > latestWrite)))) {
          latest = snapshot;
        }
      }
    } catch {
      // Ignorar entradas corruptas y probar el siguiente almacenamiento
    }
  }
  return latest;
}

export function saveCatalogSnapshot(
  data: PublicVehicleRow[],
  total: number,
  version: CatalogVersion | null = null,
  exchangeRate: NumericInput = null,
) {
  if (!Array.isArray(data) || data.length !== total) return;
  // Una respuesta vieja del CDN no puede convertirse en nueva por conocer la
  // revisión de /config. El snapshot conserva únicamente su versión de origen.
  if (isCatalogVersionBehind(version, getStoredCatalogVersion())) return;
  const previous = readCatalogSnapshot(0, { allowStale: true });
  if (isCatalogVersionBehind(version, previous?.version)) return;
  keepSnapshot({ data, total, version, exchangeRate, timestamp: Date.now() });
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

/** El recibo confirma una fila. La versión y la antigüedad siguen siendo las del catálogo completo. */
export function retainCatalogSnapshotAfterEdit(version?: CatalogVersion | null, entry?: PublicVehicleRow) {
  const snapshot = readCatalogSnapshot(undefined, { allowStale: true });
  if (!snapshot || (version != null && !isCatalogVersionBehind(snapshot.version, version))) return;
  const data = entry ? snapshot.data.map(row => String(row.id) === String(entry.id) &&
    !isCatalogVersionBehind(entry.revision, row.revision) ? { ...row, ...entry, photoRevision: entry.photoRevision } : row) : snapshot.data;
  keepSnapshot({ ...snapshot, data, retainedAfterEdit: true });
}

/** Una cotización confirmada sirve para filtrar sin adelantar la revisión del stock. */
export function retainCatalogPricing(version: CatalogVersion, rate: number) {
  const snapshot = readCatalogSnapshot(undefined, { allowStale: true });
  if (!snapshot || !isCatalogVersionBehind(snapshot.version, version) ||
      isCatalogVersionBehind(version, snapshot.pricingVersion)) return;
  keepSnapshot({ ...snapshot, exchangeRate: rate, pricingVersion: String(version) });
}

function keepSnapshot(snapshot: PublicCatalogSnapshot) {
  const writtenAt = Math.max(Date.now(), (snapshot.writtenAt ?? 0) + 1);
  const payload = JSON.stringify({ ...snapshot, writtenAt });
  const [primary, backup] = getAvailableStorages();
  if (!primary) return;
  try {
    primary.setItem(KEY, payload);
  } catch {
    try { backup?.setItem(KEY, payload); } catch {}
    return;
  }
  // El respaldo previo ya está incorporado o fue reemplazado por una lectura más nueva.
  try { backup?.removeItem(KEY); } catch {}
}

// -------------------------------------------------------------
// Caché de detalle de vehículo individual (memoria + sessionStorage)
// -------------------------------------------------------------
interface DetailEntry {
  row: PublicVehicleRow | null;
  timestamp: number;
  version?: CatalogVersion | null;
  revision?: VehicleRevision | null;
}

const detailMemoryCache = new Map<string, DetailEntry>();
const DETAIL_TTL_MS = 300_000;
const DETAIL_PREFIX = 'centronea_auto_detail_';
const MAX_DETAILS = 100;

export function clearAutoDetailCache(id?: VehicleId | null, { keepUnavailable = false } = {}) {
  if (id != null) {
    if (keepUnavailable && readDetailEntry(String(id))?.row === null) return;
    detailMemoryCache.delete(String(id));
    try { sessionStorage.removeItem(`${DETAIL_PREFIX}${id}`); } catch {}
    return;
  }
  for (const [key, entry] of detailMemoryCache) {
    if (!keepUnavailable || entry.row !== null) detailMemoryCache.delete(key);
  }
  if (typeof window !== 'undefined') {
    try {
      Object.keys(sessionStorage).forEach((key) => {
        if (key.startsWith(DETAIL_PREFIX) &&
            (!keepUnavailable || readDetailEntry(key.slice(DETAIL_PREFIX.length))?.row !== null)) sessionStorage.removeItem(key);
      });
    } catch {}
  }
}

function readDetailEntry(id: string): DetailEntry | undefined {
  let entry = detailMemoryCache.get(id);
  try {
    if (!entry) {
      const raw = sessionStorage.getItem(`${DETAIL_PREFIX}${id}`);
      const stored: unknown = raw ? JSON.parse(raw) : null;
      if (typeof stored === 'object' && stored !== null && 'row' in stored &&
          (stored.row === null || (isVehicleRow(stored.row) && String(stored.row.id) === id)) &&
          'timestamp' in stored && typeof stored.timestamp === 'number') {
        entry = stored as DetailEntry;
      }
    }
  } catch {}
  if (entry && Date.now() - entry.timestamp < DETAIL_TTL_MS) return entry;
  if (entry) clearAutoDetailCache(id);
}

export function getCachedDetail(targetId: VehicleId | null | undefined, revision?: VehicleRevision | null): PublicVehicleRow | null {
  if (targetId == null) return null;
  const id = String(targetId);
  const entry = readDetailEntry(id);
  if (entry?.row) {
    if (revision == null || String(entry.row.revision) === String(revision)) {
      rememberDetail(id, entry);
      return entry.row;
    }
    // Una tarjeta anterior al detalle cacheado no invalida la ficha vigente.
    if (isCatalogVersionBehind(revision, entry.row.revision)) return null;
    clearAutoDetailCache(id);
  }
  return null;
}

export function isPublicDetailUnavailable(id: VehicleId, row: PublicVehicleRow) {
  const entry = readDetailEntry(String(id));
  if (entry?.row !== null) return false;
  return entry.revision != null ? !isCatalogVersionBehind(entry.revision, row.revision)
    : !isCatalogVersionBehind(entry.version, row.version);
}

export function markPublicDetailUnavailable(id: VehicleId, version?: CatalogVersion | null, revision?: VehicleRevision | null) {
  const previous = readDetailEntry(String(id));
  storeDetailEntry(String(id), {
    row: null, timestamp: Date.now(),
    version: isCatalogVersionBehind(version, previous?.version) ? previous?.version : version,
    revision: isCatalogVersionBehind(revision, previous?.revision) ? previous?.revision : revision,
  });
}

export function saveCachedDetail(targetId: VehicleId | null | undefined, row: PublicVehicleRow | null | undefined) {
  if (targetId == null || !row || String(row.id) !== String(targetId) || isPublicDetailUnavailable(targetId, row)) return;
  storeDetailEntry(String(targetId), { row, timestamp: Date.now() });
}

function rememberDetail(id: string, entry: DetailEntry) {
  detailMemoryCache.delete(id);
  detailMemoryCache.set(id, entry);
  const oldest = detailMemoryCache.keys().next().value;
  if (detailMemoryCache.size > MAX_DETAILS && oldest !== undefined) detailMemoryCache.delete(oldest);
}

function storeDetailEntry(id: string, entry: DetailEntry) {
  rememberDetail(id, entry);
  try {
    sessionStorage.setItem(`${DETAIL_PREFIX}${id}`, JSON.stringify(entry));
    const keys = Object.keys(sessionStorage).filter(key => key.startsWith(DETAIL_PREFIX));
    if (keys.length <= MAX_DETAILS) return;
    const oldest = keys.map(key => ({
      key,
      timestamp: readDetailTimestamp(sessionStorage.getItem(key)),
    })).sort((a, b) => a.timestamp - b.timestamp);
    for (const item of oldest.slice(0, keys.length - MAX_DETAILS)) sessionStorage.removeItem(item.key);
  } catch {}
}

function readDetailTimestamp(raw: string | null) {
  try {
    const timestamp: unknown = JSON.parse(raw ?? 'null')?.timestamp;
    return typeof timestamp === 'number' && Number.isFinite(timestamp) ? timestamp : 0;
  } catch { return 0; }
}
