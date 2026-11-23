import { mixCatalog } from './catalogMix.js';
import { DEFAULT_PAGE_SIZE } from '../../shared/constants.js';
import { extractSearchCriteria, normalizeCatalogText } from '../../shared/catalogSearch.js';
import { parseOptionalNumber, parsePositiveInteger } from './carNormalizer.js';
import type { AdminVehicleRow, CatalogPage, InventoryFilters, PublicVehicleRow } from '../types/catalog.js';

const automaticCorpus = /caja automatica|transmision:? automatica|transmision:? cvt|caja cvt|continuamente variable|tiptronic|dsg|powershift|cvt/;
const manualCorpus = /caja manual|transmision:? manual|caja mecanica|manual de/;
const timestampValue = (value: unknown) => {
  const text = String(value ?? '');
  const milliseconds = Date.parse(text);
  // PostgreSQL conserva microsegundos; no perder el orden de ediciones cercanas.
  return Number.isFinite(milliseconds) ? milliseconds * 1000 + Number((text.match(/\.(\d+)/)?.[1] || '').padEnd(6, '0').slice(3, 6)) : null;
};

declare const completeCatalog: unique symbol;

export function isCompleteCatalog<Row extends PublicVehicleRow>(
  snapshot: CatalogPage<Row> | null | undefined,
): snapshot is CatalogPage<Row> & { readonly [completeCatalog]: true } {
  return Array.isArray(snapshot?.data) && Number.isFinite(snapshot.total) && snapshot.data.length >= snapshot.total;
}

/** Misma búsqueda del SQL, sobre un stock pequeño ya descargado. */
export function selectCatalog<Row extends AdminVehicleRow>(
  snapshot: CatalogPage<Row>,
  filters: InventoryFilters = {},
  { admin = false } = {},
): CatalogPage<Row> {
  const { textTokens, isAuto, isManual } = extractSearchCriteria(filters.query);
  const rate = parseOptionalNumber(snapshot.exchangeRate) ?? 0;
  const price = (car: Row) => {
    const usd = parseOptionalNumber(car.precio), ars = parseOptionalNumber(car.precio_ars);
    return (filters.currency || 'USD') === 'USD'
      ? usd ?? (rate > 0 && ars != null ? ars / rate : null)
      : ars ?? (rate > 0 && usd != null ? usd * rate : null);
  };
  const min = parseOptionalNumber(filters.minPrice), max = parseOptionalNumber(filters.maxPrice);
  const searchesText = textTokens.length > 0 || isAuto || isManual;
  let data = snapshot.data.filter(car => {
    if (filters.estado && filters.estado !== 'Todos' && car.estado !== filters.estado) return false;
    if (filters.tipo_vehiculo && car.tipo_vehiculo !== filters.tipo_vehiculo) return false;
    if (searchesText) {
      const corpus = normalizeCatalogText([car.marca, car.modelo, car.color, car.combustible, car.transmision, car.anio, car.descripcion,
        ...(admin ? [car.estado, car.kilometros, car.precio, car.precio_ars] : [])].join(' '));
      if (!textTokens.every(token => corpus.includes(token))) return false;
      if (isAuto || isManual) {
        const transmission = normalizeCatalogText(car.transmision ?? '');
        const model = normalizeCatalogText(car.modelo ?? '');
        if (isAuto && !(/automat|cvt/.test(transmission) || automaticCorpus.test(corpus) || /\b(at|6at|aut|tiptronic|cvt|dsg)\b/.test(model))) return false;
        if (isManual && !(/manual|mecanic/.test(transmission) || manualCorpus.test(corpus) || /\b(mt|manual)\b/.test(model))) return false;
      }
    }
    if (min == null && max == null) return true;
    const value = price(car);
    return (min == null || (value != null && value >= min)) && (max == null || (value != null && value <= max));
  });
  const sort = filters.sortBy || 'price_desc';
  const archive = admin && !/^(created|published)_/.test(sort)
    ? filters.trash === 'only' ? 'deleted_at' : filters.sold === 'only' ? 'sold_at' : null : null;
  const ascending = !archive && sort.endsWith('_asc');
  const priceArs = (car: Row) => parseOptionalNumber(car.precio_ars) ?? (rate > 0 && car.precio != null ? Number(car.precio) * rate : null);
  const orderValue = (car: Row) => archive ? timestampValue(car[archive]) : sort.startsWith('price_')
    ? priceArs(car)
    : sort.startsWith('year_') ? parseOptionalNumber(car.anio)
      : timestampValue(sort.startsWith('created_') ? car.fecha_agregacion : car.updated_at || car.revision || car.fecha_agregacion);
  // Un snapshot antiguo sin cotización conserva el orden calculado por SQL.
  if (!admin && sort === 'mixed' && filters.rotation) {
    data = mixCatalog(data, priceArs, filters.rotation.period, filters.rotation.economySlots);
  } else if (archive || !sort.startsWith('price_') || rate > 0) {
    const orderValues = new Map(data.map(car => [car, orderValue(car)]));
    const tieDirection = ascending && /^(created|published)_/.test(sort) ? -1 : 1;
    data.sort((a, b) => {
      const left = orderValues.get(a), right = orderValues.get(b);
      if (left == null && right != null) return 1;
      if (right == null && left != null) return -1;
      const difference = left != null && right != null ? (left - right) * (ascending ? 1 : -1) : 0;
      const idOrder = String(a.id) < String(b.id) ? 1 : String(a.id) > String(b.id) ? -1 : 0;
      return difference || idOrder * tieDirection;
    });
  }
  const page = parsePositiveInteger(filters.page, 1, 100000);
  const pageSize = parsePositiveInteger(filters.pageSize, DEFAULT_PAGE_SIZE, 100);
  return { ...snapshot, data: data.slice((page - 1) * pageSize, page * pageSize), total: data.length };
}
