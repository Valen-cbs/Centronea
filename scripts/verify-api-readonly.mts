// Consulta únicamente metadatos, configuración pública y catálogo. No ejecuta escrituras.
import { config } from 'dotenv';
import assert from 'node:assert/strict';
import { getSql } from '../api/_lib/db.ts';
import { getCatalog } from '../api/_services/autoService.ts';
import { getPublicConfig } from '../api/_services/configService.ts';
import { autoQuerySchema } from '../api/_schemas/autoSchemas.ts';

type PriceFields = { precio?: unknown; precio_ars?: unknown };

config({ quiet: true });

try {
  const columns = await getSql()`SELECT column_name, udt_name FROM information_schema.columns WHERE table_schema='public' AND table_name='autos'`;
  const types = Object.fromEntries(columns.map(row => [row.column_name, row.udt_name]));
  assert.equal(types.id, 'uuid'); assert.equal(types.fotos, '_text'); assert.equal(types.updated_at, 'timestamptz');
  const cfg = await getPublicConfig();
  assert(!Object.hasOwn(cfg, 'agent_business_guide'));
  const catalog = await getCatalog(autoQuerySchema.parse({ pageSize: 100 }));
  const rate = Number(cfg.usd_to_ars_rate);
  assert(rate > 0);
  assert(Array.isArray(catalog.data));
  const effective = (car: PriceFields) => Number(car.precio_ars ?? Number(car.precio) * rate);
  assert(catalog.data.every((car, index, cars) => index === 0 || effective(cars[index - 1]) >= effective(car)));
  const beyond = await getCatalog(autoQuerySchema.parse({ page: 100000 }));
  assert.equal(beyond.data.length, 0); assert.equal(beyond.total, catalog.total);
  // Comparar filtros contra una referencia independiente cuando el inventario cabe en la página.
  if (catalog.total <= 100) {
    for (const currency of ['ARS', 'USD'] as const) {
      const minPrice = currency === 'ARS' ? 19000000 : 15000;
      const price = (car: PriceFields) => currency === 'ARS'
        ? Number(car.precio_ars ?? Number(car.precio) * rate)
        : Number(car.precio ?? Number(car.precio_ars) / rate);
      const expected = catalog.data.filter(car => price(car) >= minPrice).length;
      const actual = await getCatalog(autoQuerySchema.parse({ currency, minPrice, pageSize: 100 }));
      assert.equal(actual.total, expected);
    }
  }
  console.log('Verificación de lectura completada: esquema, orden, filtros, paginación y configuración pública.');
  console.log(`Vehículos en catálogo: ${catalog.total}. No se modificaron datos.`);
} catch (error) {
  console.error('Falló la verificación de lectura:', error instanceof Error ? error.name : 'Error');
  process.exitCode = 1;
}
