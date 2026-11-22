import { expect, it } from 'vitest';
import { selectCatalog, isCompleteCatalog } from '../src/lib/catalogQuery.js';

const snapshot = { total: 4, version: '42', exchangeRate: 1200, data: [
  { id: 'a', marca: 'Toyota', modelo: 'Corolla CVT', transmision: 'Automática', estado: 'Usado', tipo_vehiculo: 'auto', precio: 20000, descripcion: 'Tapizado de cuero', anio: 2023, revision: '2026-10-27', fecha_agregacion: '2025-01-01' },
  { id: 'b', marca: 'Ford', modelo: 'Ka MT', transmision: 'Manual', estado: 'Usado', tipo_vehiculo: 'auto', precio_ars: 12000000, anio: 2020, revision: '2026-10-26', fecha_agregacion: '2026-01-01' },
  { id: 'c', marca: 'Honda', modelo: 'Wave', transmision: 'Manual', estado: 'Nuevo', tipo_vehiculo: 'moto', precio: 1500, anio: 2026, revision: '2026-10-28', fecha_agregacion: '2026-02-01' },
  { id: 'd', marca: 'Renault', modelo: 'Koleos', transmision: 'CVT', estado: 'Usado', tipo_vehiculo: 'auto', precio: 30000, anio: 2024, revision: '2026-10-25', fecha_agregacion: '2026-03-01' },
] };
const ids = (filters: Parameters<typeof selectCatalog>[1], options?: Parameters<typeof selectCatalog>[2]) => selectCatalog(snapshot, filters, options).data.map(car => car.id);
it('combina términos, acentos y transmisión sin cambiar la búsqueda comercial', () => {
  expect(ids({ query: 'caja automática toyota cuero' })).toEqual(['a']);
  expect(ids({ query: 'mecánica Ford' })).toEqual(['b']);
  expect(ids({ query: 'cvt' })).toEqual(['d', 'a']);
  expect(ids({ query: 'Toyota inexistente' })).toEqual([]);
});
it('ordena importes USD/ARS con la cotización del mismo snapshot y filtra cero correctamente', () => {
  expect(ids({ sortBy: 'price_asc' })).toEqual(['c', 'b', 'a', 'd']);
  expect(ids({ currency: 'USD', minPrice: 0, maxPrice: 10000 })).toEqual(['b', 'c']);
  expect(ids({ currency: 'ARS', minPrice: 12000000, maxPrice: 24000000 })).toEqual(['a', 'b']);
  expect(ids({ minPrice: 0, maxPrice: 0 })).toEqual([]);
});
it('pagina después de filtrar y mantiene total/version sin mutar el snapshot', () => {
  const before = JSON.stringify(snapshot);
  const result = selectCatalog(snapshot, { estado: 'Usado', sortBy: 'price_desc', page: 2, pageSize: 2 });
  expect(result.data.map(car => car.id)).toEqual(['b']);
  expect(result.total).toBe(3);
  expect(result.version).toBe('42');
  expect(JSON.stringify(snapshot)).toBe(before);
  expect(isCompleteCatalog(snapshot)).toBe(true);
  expect(isCompleteCatalog({ ...snapshot, total: 40 })).toBe(false);
});
it('conserva las fechas de carga y actualización y las búsquedas administrativas', () => {
  expect(ids({ sortBy: 'created_desc' }, { admin: true })).toEqual(['d', 'c', 'b', 'a']);
  expect(ids({ sortBy: 'published_desc' }, { admin: true })).toEqual(['c', 'a', 'b', 'd']);
  expect(ids({ query: '12000000' }, { admin: true })).toEqual(['b']);
  expect(ids({ query: '12000000' })).toEqual([]);
});
