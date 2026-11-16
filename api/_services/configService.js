import { getCarSummariesByIds } from '../_repositories/autosRepository.js';
import { carIdSchema } from '../../shared/carSchemas.js';
import { getAllConfig, getConfigValue, getCatalogRevision, updateConfig } from '../_repositories/configRepository.js';
import { HttpError } from '../_lib/httpError.js';
import { rememberData, invalidateData } from '../_lib/dataCache.js';
import { toPublicAuto } from '../../shared/publicAuto.js';

const PUBLIC_CAROUSEL_KEYS = ['initialCars', 'cycle1Cars', 'cycle2Cars', 'cycle3Cars',
  'savedAt', 'intervalHours', 'resetHours', 'maxCycles', 'carsPerCycle',
  'peakHourStart', 'peakHourEnd', 'cycleOverride'];

const PUBLIC_KEYS = ['usd_to_ars_rate', 'centronea_carousel_config', 'whatsapp_phone', 'catalog_version'];
export async function getPublicConfig() {
  return rememberData('config', { type: 'public' }, buildPublicConfig, { ttlSeconds: 30 });
}

async function buildPublicConfig() {
  const all = await getAllConfig();
  const publicConfig = Object.fromEntries(PUBLIC_KEYS.filter(key => Object.hasOwn(all, key)).map(key => [key, all[key]]));
  if (publicConfig.centronea_carousel_config) {
    let carousel;
    try { carousel = JSON.parse(publicConfig.centronea_carousel_config); } catch { carousel = {}; }
    if (!carousel || typeof carousel !== 'object' || Array.isArray(carousel)) carousel = {};
    carousel = Object.fromEntries(PUBLIC_CAROUSEL_KEYS.filter(key => Object.hasOwn(carousel, key))
      .map(key => [key, carousel[key]]));
    const extractIds = (arr) =>
      Array.isArray(arr)
        ? [...new Set(arr.map(c => c?.id).filter(id => carIdSchema.safeParse(id).success))].slice(0, 5)
        : [];

    const cycleKeys = ['initialCars', 'cycle1Cars', 'cycle2Cars', 'cycle3Cars'];
    const extractedMap = {};
    const allIds = new Set();
    const assignedIds = new Set();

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

    const currentCars = allIds.size > 0 ? await getCarSummariesByIds([...allIds]) : [];
    const carMap = new Map(currentCars.map(car => [car.id, toPublicAuto(car)]));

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
  const rate = Number(await rememberData('config', { type: 'exchange-rate' },
    () => getConfigValue('usd_to_ars_rate'), { ttlSeconds: 120 }));
  if (!Number.isFinite(rate) || rate <= 0) {
    throw new HttpError(503, 'La cotización no está disponible. Reintentá en unos instantes.');
  }
  return rate;
}

export async function getAllAdminConfig() {
  return getAllConfig();
}

export async function updateConfigValue(clave, valor) {
  await updateConfig(clave, valor);
  invalidateData('config');
  if (clave === 'usd_to_ars_rate') {
    invalidateData('vehicles');
    try {
      return await getCatalogRevision();
    } catch (error) {
      console.error('[config] Cotización confirmada; no se pudo leer su revisión:', error?.message);
      return null;
    }
  }
}
