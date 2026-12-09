import { EXCHANGE_RATE_KEY, exchangeRateSchema } from '../../shared/exchangeRate.ts';
import type { AdminOperation } from '../_repositories/adminOperationRepository.ts';
import { MIX_CONFIG_KEY } from '../../shared/catalogMix.ts';
import { getCarSummariesByIds } from '../_repositories/autosRepository.ts';
import { carIdSchema } from '../../shared/carSchemas.ts';
import { getAllConfig, getConfigValue, getCatalogRevision, updateConfig, writeExchangeRate } from '../_repositories/configRepository.ts';
import { HttpError } from '../_lib/httpError.ts';
import { rememberData, invalidateData } from '../_lib/dataCache.ts';
import { publishedPhotoUrl } from '../_lib/r2PhotoUrls.ts';
import { toPublicAuto } from '../../shared/publicAuto.ts';
import type { ConfigCommand } from '../_schemas/configSchemas.ts';

const PUBLIC_CAROUSEL_KEYS = ['initialCars', 'cycle1Cars', 'cycle2Cars', 'cycle3Cars',
  'savedAt', 'intervalHours', 'resetHours', 'maxCycles', 'carsPerCycle',
  'peakHourStart', 'peakHourEnd', 'cycleOverride'];

const PUBLIC_KEYS = [MIX_CONFIG_KEY, EXCHANGE_RATE_KEY, 'usd_to_ars_revision', 'centronea_carousel_config', 'whatsapp_phone', 'catalog_version'];
export const isPublicConfigKey = (key: string) => PUBLIC_KEYS.includes(key);

export async function getPublicConfig() {
  return rememberData('config', { type: 'public' }, buildPublicConfig, { ttlSeconds: process.env.VERCEL === '1' ? 0 : 30 });
}

async function buildPublicConfig() {
  // Si el catálogo cambió entre las dos lecturas, descartar la proyección completa.
  for (let attempt = 0; attempt < 2; attempt++) {
    const config = await projectPublicConfig(await getAllConfig());
    if (config) return config;
  }
  throw new HttpError(503, 'La configuración se está actualizando. Reintentá en unos instantes.');
}

async function projectPublicConfig(all: Awaited<ReturnType<typeof getAllConfig>>) {
  const publicConfig = Object.fromEntries(PUBLIC_KEYS.filter(key => Object.hasOwn(all, key)).map(key => [key, all[key]]));
  if (publicConfig.centronea_carousel_config) {
    let raw: unknown;
    try { raw = JSON.parse(publicConfig.centronea_carousel_config); } catch { raw = {}; }
    const stored = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw as Record<string, unknown> : {};
    const carousel: Record<string, unknown> = Object.fromEntries(PUBLIC_CAROUSEL_KEYS.filter(key => Object.hasOwn(stored, key))
      .map(key => [key, stored[key]]));
    const extractIds = (arr: unknown): string[] => {
      if (!Array.isArray(arr)) return [];
      const ids = arr.map(car => carIdSchema.safeParse(car?.id))
        .flatMap(result => result.success ? [result.data] : []);
      return [...new Set(ids)].slice(0, 5);
    };

    const cycleKeys = ['initialCars', 'cycle1Cars', 'cycle2Cars', 'cycle3Cars'];
    const extractedMap: Record<string, string[]> = {};
    const allIds = new Set<string>();
    const assignedIds = new Set<string>();

    for (const key of cycleKeys) {
      if (key === 'initialCars' || Array.isArray(carousel[key])) {
        const ids = extractIds(carousel[key]).filter((id) => {
          if (assignedIds.has(id)) return false;
          assignedIds.add(id);
          return true;
        });
        extractedMap[key] = ids;
        ids.forEach(id => allIds.add(id));
      }
    }

    const snapshot = allIds.size ? await getCarSummariesByIds([...allIds]) : null;
    if (snapshot && (snapshot.version ?? null) !== (publicConfig.catalog_version ?? null)) return null;
    const carMap = new Map(snapshot?.cars.map(car => [car.id, toPublicAuto(Array.isArray(car.fotos)
      ? { ...car, fotos: car.fotos.map(publishedPhotoUrl) } : car)]));

    for (const [key, ids] of Object.entries(extractedMap)) {
      carousel[key] = ids.map(id => carMap.get(id)).filter(Boolean);
    }
    for (const key of cycleKeys) {
      if (Object.hasOwn(carousel, key) && !Object.hasOwn(extractedMap, key)) carousel[key] = [];
    }
    publicConfig.centronea_carousel_config = JSON.stringify(carousel);
  }
  return publicConfig;
}

export async function getExchangeRate() {
  return requireExchangeRate(await rememberData('config', { type: 'exchange-rate' },
    () => getConfigValue(EXCHANGE_RATE_KEY), { ttlSeconds: 120 }));
}

export function requireExchangeRate(value: unknown): number {
  const rate = Number(value);
  if (!Number.isFinite(rate) || rate <= 0) {
    throw new HttpError(503, 'La cotización no está disponible. Reintentá en unos instantes.');
  }
  return rate;
}

export async function getAllAdminConfig() {
  return getAllConfig();
}

export async function updateConfigValue(clave: ConfigCommand['clave'], valor: ConfigCommand['valor'], expected: string | null = null) {
  const result = await updateConfig(clave, clave === EXCHANGE_RATE_KEY ? String(exchangeRateSchema.parse(valor)) : valor, expected);
  if (!result && expected !== null) throw new HttpError(409, 'La configuración cambió. Revisá el valor vigente antes de volver a guardar.');
  const changed = result?.changed ?? true;
  if (clave === EXCHANGE_RATE_KEY) {
    if (changed) invalidateData('vehicles');
    try {
      return { changed, version: await getCatalogRevision() };
    } catch (error) {
      console.error('[config] Cotización confirmada; no se pudo leer su revisión:', error instanceof Error ? error.message : error);
      return { changed, version: null };
    }
  }
  return { changed, revision: result?.revision };
}

type ExchangeRateWriter = (
  value: number, expected: string | null, operation: AdminOperation,
) => Promise<{ value: number; revision: string } | null>;

export async function updateExchangeRate(value: number, expected: string | null, operation: AdminOperation,
  write: ExchangeRateWriter = writeExchangeRate) {
  const result = await write(value, expected, operation);
  if (!result) throw new HttpError(409, 'La cotización cambió. Revisá el valor vigente antes de volver a guardar.');
  invalidateData('config');
  invalidateData('vehicles');
  return { ok: true as const, ...result, version: operation.version ?? null };
}
