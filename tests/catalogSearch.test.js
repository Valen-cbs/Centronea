import { describe, it, expect } from 'vitest';
import { parseSearchTokens, getPaginatedCatalog } from '../api/_repositories/autosRepository.js';

describe('catalogSearch - Tokenización y Búsqueda Inteligente', () => {
  describe('parseSearchTokens', () => {
    it('tokeniza términos simples eliminando mayúsculas y espacios extras', () => {
      expect(parseSearchTokens('  Renault   Clio  ')).toEqual(['renault', 'clio']);
    });

    it('elimina conectores y stopwords comunes en español', () => {
      expect(parseSearchTokens('auto renault con caja cvt')).toEqual(['renault', 'cvt']);
      expect(parseSearchTokens('caja automatica cvt')).toEqual(['automatica', 'cvt']);
    });

    it('normaliza tildes y caracteres diacríticos', () => {
      expect(parseSearchTokens('caja automática')).toEqual(['automatica']);
      expect(parseSearchTokens('edición especial')).toEqual(['edicion', 'especial']);
      expect(parseSearchTokens('año 2022')).toEqual(['ano', '2022']);
    });

    it('preserva números decimales y versiones de motor sin romperlos', () => {
      expect(parseSearchTokens('renault 1.6 16v')).toEqual(['renault', '1.6', '16v']);
      expect(parseSearchTokens('toyota 2.8 tdi')).toEqual(['toyota', '2.8', 'tdi']);
      expect(parseSearchTokens('peugeot 1,6')).toEqual(['peugeot', '1.6']);
    });

    it('retorna arreglo vacío si la consulta está vacía o es solo espacios', () => {
      expect(parseSearchTokens('')).toEqual([]);
      expect(parseSearchTokens('   ')).toEqual([]);
    });

    it('conserva tokens crudos si todos coincidieron con stopwords para no dejar vacía la búsqueda', () => {
      expect(parseSearchTokens('auto')).toEqual(['auto']);
      expect(parseSearchTokens('caja')).toEqual(['caja']);
    });
  });

  describe('Integración con base de datos (si DATABASE_URL está configurada)', () => {
    const hasDb = Boolean(process.env.DATABASE_URL);

    it.runIf(hasDb)('permite combinar marca con términos de la descripción ("renault cvt")', async () => {
      const result = await getPaginatedCatalog({ query: 'renault cvt', pageSize: 50 }, false);
      expect(result.total).toBeGreaterThan(0);
      for (const car of result.data) {
        expect(car.marca.toLowerCase()).toContain('renault');
        const descAndModel = `${car.modelo} ${car.descripcion || ''}`.toLowerCase();
        expect(descAndModel).toContain('cvt');
      }
    });

    it.runIf(hasDb)('búsqueda de "cvt" y "caja automatica cvt" devuelven vehículos automáticos CVT', async () => {
      const resultCvt = await getPaginatedCatalog({ query: 'cvt', pageSize: 50 }, false);
      const resultAutoCvt = await getPaginatedCatalog({ query: 'caja automatica cvt', pageSize: 50 }, false);
      expect(resultCvt.total).toBeGreaterThan(0);
      expect(resultAutoCvt.total).toBe(resultCvt.total);
    });

    it.runIf(hasDb)('permite combinar marca con atributos de confort ("toyota cuero")', async () => {
      const result = await getPaginatedCatalog({ query: 'toyota cuero', pageSize: 50 }, false);
      expect(result.total).toBeGreaterThan(0);
      for (const car of result.data) {
        expect(car.marca.toLowerCase()).toContain('toyota');
        expect((car.descripcion || '').toLowerCase()).toContain('cuero');
      }
    });

    it.runIf(hasDb)('búsqueda vacía retorna el catálogo completo con campos esperados', async () => {
      const result = await getPaginatedCatalog({ query: '', pageSize: 12 }, false);
      expect(result.total).toBeGreaterThan(0);
      expect(result.data.length).toBeLessThanOrEqual(12);
      const car = result.data[0];
      expect(car).toHaveProperty('id');
      expect(car).toHaveProperty('marca');
      expect(car).toHaveProperty('modelo');
      expect(car).toHaveProperty('fotos');
      expect(car).not.toHaveProperty('clean_corpus');
    });
  });
});
