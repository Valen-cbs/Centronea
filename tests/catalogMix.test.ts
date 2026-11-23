import { expect, it } from 'vitest';
import { selectCatalog } from '../src/lib/catalogQuery.js';
import { DEFAULT_PAGE_SIZE } from '../shared/constants.js';
import { DEFAULT_MIX, ECONOMY_SLOTS, MIX_CONFIG_KEY, readCatalogMix } from '../shared/catalogMix.js';
import { configUpdateSchema } from '../api/_schemas/configSchemas.js';

const stock = Array.from({ length: 48 }, (_, index) => ({
  id: index + 1, precio: index + 2, estado: 'Usado',
}));
const data = [...stock, { id: 49, precio: 1, estado: 'Nuevo' }, { id: 50, precio: 0.5, estado: 'Nuevo' }];
const snapshot = { data, total: data.length, exchangeRate: 1000 };
const page = (period: number, economySlots: number, number = 1) => selectCatalog(snapshot, {
  sortBy: 'mixed', rotation: { period, economySlots }, page: number,
}).data.map(car => car.id);

it.each(ECONOMY_SLOTS)('reserva %i lugares económicos y todos los vehículos reales llegan a portada', slots => {
  const appearances = new Map<number, number>();
  for (let turn = 0; turn < 24; turn++) {
    const first = page(turn, slots);
    expect(first.filter(id => id <= 24)).toHaveLength(slots);
    expect(first.every(id => id <= 48)).toBe(true);
    expect(first).toEqual(page(turn, slots));
    expect(first).not.toEqual(page(turn + 1, slots));
    for (const id of first) appearances.set(id, (appearances.get(id) ?? 0) + 1);
    const all = Array.from({ length: 5 }, (_, i) => page(turn, slots, i + 1)).flat();
    expect(new Set(all).size).toBe(data.length);
    expect(all.slice(-2)).toEqual([49, 50]);
  }
  for (const { id } of stock) expect(appearances.get(id)).toBe(id <= 24 ? slots : DEFAULT_PAGE_SIZE - slots);
});

it('respeta filtros y el orden de precio explícito, incluso para muestras', () => {
  const rotation = { period: 1, economySlots: 3 };
  expect(selectCatalog(snapshot, { estado: 'Nuevo', sortBy: 'mixed', rotation }).total).toBe(2);
  expect(selectCatalog(snapshot, { sortBy: 'price_asc', rotation }).data[0].id).toBe(50);
  expect(selectCatalog(snapshot, { sortBy: 'price_desc', rotation }).data[0].id).toBe(48);
});

it('valida la configuración antes de guardarla y admite catálogos sin configuración previa', () => {
  for (const [value, valid] of [[{ hours: 1, economySlots: 4 }, true], [{ hours: 0, economySlots: 4 }, false],
    [{ hours: 1, economySlots: 12 }, false]] as const) {
    expect(configUpdateSchema.safeParse({ clave: MIX_CONFIG_KEY, valor: JSON.stringify(value) }).success).toBe(valid);
  }
  expect(readCatalogMix(undefined)).toEqual(DEFAULT_MIX);
  expect(readCatalogMix('incompleto')).toEqual(DEFAULT_MIX);
});
