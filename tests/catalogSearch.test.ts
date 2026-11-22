import { describe, it, expect } from 'vitest';
import { parseSearchTokens } from '../api/_repositories/autosRepository.js';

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

});
