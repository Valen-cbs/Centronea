import { DEFAULT_PAGE_SIZE } from './constants.ts';

export function isEconomyPosition(position: number, economySlots: number) {
  return Math.floor(position * economySlots / DEFAULT_PAGE_SIZE) >
    Math.floor((position - 1) * economySlots / DEFAULT_PAGE_SIZE);
}

export const MIX_CONFIG_KEY = 'catalog_mix';
export const MIX_HOURS = [1, 3, 6, 12] as const;
export const ECONOMY_SLOTS = [2, 3, 4] as const;
export const DEFAULT_MIX = { hours: 3, economySlots: 3 };
export const SAMPLE_MAX_ARS = 1000;

export function isCatalogMix(value: unknown): value is typeof DEFAULT_MIX {
  if (!value || typeof value !== 'object') return false;
  return 'hours' in value && MIX_HOURS.some(hours => hours === value.hours) &&
    'economySlots' in value && ECONOMY_SLOTS.some(slots => slots === value.economySlots);
}

export function readCatalogMix(raw: unknown) {
  try {
    const value = typeof raw === 'string' ? JSON.parse(raw) : raw;
    return isCatalogMix(value) ? value : DEFAULT_MIX;
  } catch { return DEFAULT_MIX; }
}
