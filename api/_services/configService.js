import { getCarSummariesByIds } from '../_repositories/autosRepository.js';
import { carIdSchema } from '../../shared/carSchemas.js';
import { getAllConfig, getConfigValue, updateConfig } from '../_repositories/configRepository.js';
import { HttpError } from '../_lib/httpError.js';
import { rememberData, invalidateData } from '../_lib/dataCache.js';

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
    const selections = Array.isArray(carousel.initialCars) ? carousel.initialCars : [];
    const ids = [...new Set(selections.map(car => car?.id).filter(id => carIdSchema.safeParse(id).success))].slice(0, 5);
    const currentCars = await getCarSummariesByIds(ids);
    carousel.initialCars = ids.map(id => currentCars.find(car => car.id === id)).filter(Boolean);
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
}
