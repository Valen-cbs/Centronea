import { describe, it, expect } from 'vitest';
import {
  normalizeCarPhotos,
  parseOptionalNumber,
  parsePositiveInteger,
  hasNumericValue,
  formatPrice,
  formatKilometers,
  normalizeAutoRow,
} from '../src/lib/carNormalizer.js';

describe('carNormalizer - Normalización del Dominio de Vehículos', () => {
  describe('normalizeCarPhotos', () => {
    it('retorna array vacío ante null, undefined o tipos vacíos', () => {
      expect(normalizeCarPhotos(null)).toEqual([]);
      expect(normalizeCarPhotos(undefined)).toEqual([]);
      expect(normalizeCarPhotos('')).toEqual([]);
      expect(normalizeCarPhotos('   ')).toEqual([]);
      expect(normalizeCarPhotos([])).toEqual([]);
    });

    it('normaliza array de strings limpiando espacios', () => {
      const input = [' https://photos.example/foto1.jpg ', 'https://photos.example/foto2.webp', '', null];
      expect(normalizeCarPhotos(input)).toEqual([
        'https://photos.example/foto1.jpg',
        'https://photos.example/foto2.webp',
      ]);
    });

    it('soporta arrays con objetos { url }', () => {
      const input = [
        { url: 'https://photos.example/1.jpg' },
        { url: ' https://photos.example/2.jpg ' },
        { sinUrl: 'invalido' },
        null,
      ];
      expect(normalizeCarPhotos(input)).toEqual([
        'https://photos.example/1.jpg',
        'https://photos.example/2.jpg',
      ]);
    });

    it('parsea strings en formato JSON con arrays de fotos', () => {
      const jsonStr = JSON.stringify(['https://photos.example/fotoA.webp', 'https://photos.example/fotoB.webp']);
      expect(normalizeCarPhotos(jsonStr)).toEqual([
        'https://photos.example/fotoA.webp',
        'https://photos.example/fotoB.webp',
      ]);
    });

    it('maneja strings individuales como una foto única', () => {
      expect(normalizeCarPhotos('https://photos.example/individual.jpg')).toEqual([
        'https://photos.example/individual.jpg',
      ]);
    });
  });

  describe('parseOptionalNumber', () => {
    it('retorna null ante valores vacíos o nulos', () => {
      expect(parseOptionalNumber(null)).toBeNull();
      expect(parseOptionalNumber(undefined)).toBeNull();
      expect(parseOptionalNumber('')).toBeNull();
      expect(parseOptionalNumber('   ')).toBeNull();
      expect(parseOptionalNumber('null')).toBeNull();
      expect(parseOptionalNumber('undefined')).toBeNull();
    });

    it('parsea números directos', () => {
      expect(parseOptionalNumber(2023)).toBe(2023);
      expect(parseOptionalNumber(0)).toBe(0);
      expect(parseOptionalNumber(15000.5)).toBe(15000.5);
    });

    it('parsea strings numéricas e ignora sufijos de kilómetros ("km")', () => {
      expect(parseOptionalNumber('15000')).toBe(15000);
      expect(parseOptionalNumber('45.000')).toBe(45);
      expect(parseOptionalNumber('25000 km')).toBe(25000);
      expect(parseOptionalNumber(' 0 KM ')).toBe(0);
    });

    it('retorna null ante strings no numéricas o NaN', () => {
      expect(parseOptionalNumber('invalido')).toBeNull();
      expect(parseOptionalNumber(Number.NaN)).toBeNull();
    });
  });

  describe('parsePositiveInteger', () => {
    it('parsea enteros positivos correctamente', () => {
      expect(parsePositiveInteger('5', 1, 100)).toBe(5);
      expect(parsePositiveInteger(12, 1, 100)).toBe(12);
    });

    it('aplica fallback ante valores menores a 1, NaN o inválidos', () => {
      expect(parsePositiveInteger('0', 1, 100)).toBe(1);
      expect(parsePositiveInteger('-5', 1, 100)).toBe(1);
      expect(parsePositiveInteger('abc', 10, 100)).toBe(10);
      expect(parsePositiveInteger(null, 12, 100)).toBe(12);
    });

    it('limita al valor máximo permitido', () => {
      expect(parsePositiveInteger('150', 1, 100)).toBe(100);
      expect(parsePositiveInteger('999999', 1, 50)).toBe(50);
    });
  });

  describe('hasNumericValue', () => {
    it('retorna true solo para números finitos válidos', () => {
      expect(hasNumericValue(100)).toBe(true);
      expect(hasNumericValue(0)).toBe(true);
      expect(hasNumericValue('250')).toBe(true);
      expect(hasNumericValue('0 km')).toBe(true);
      expect(hasNumericValue(null)).toBe(false);
      expect(hasNumericValue('')).toBe(false);
      expect(hasNumericValue('abc')).toBe(false);
    });
  });

  describe('formatPrice & formatKilometers', () => {
    it('formatea precios con separadores de miles es-AR', () => {
      expect(formatPrice(25000)).toBe('25.000');
      expect(formatPrice(35000000)).toBe('35.000.000');
      expect(formatPrice('15000')).toBe('15.000');
    });

    it('retorna cadena vacía para precios nulos o inválidos', () => {
      expect(formatPrice(null)).toBe('');
      expect(formatPrice('')).toBe('');
      expect(formatPrice('abc')).toBe('');
    });

    it('formatea kilómetros con separadores de miles es-AR', () => {
      expect(formatKilometers(0)).toBe('0');
      expect(formatKilometers(125000)).toBe('125.000');
      expect(formatKilometers(null)).toBe('');
    });
  });

  describe('normalizeAutoRow', () => {
    it('retorna null si la fila es null o undefined', () => {
      expect(normalizeAutoRow(null)).toBeNull();
      expect(normalizeAutoRow(undefined)).toBeNull();
    });

    it('normaliza una tupla completa de base de datos con fotos y precios', () => {
      const row = {
        id: 'uuid-corolla',
        marca: ' Toyota ',
        modelo: ' Corolla SEG ',
        anio: '2022',
        kilometros: '45000',
        precio: '24000',
        precio_ars: '28000000',
        descripcion: ' Impecable estado ',
        estado: 'Usado',
        fotos: ['https://photos.example/foto1.jpg', 'https://photos.example/foto2.jpg'],
        fotos_total: 5,
      };

      const normalized = normalizeAutoRow(row);
      expect(normalized).toEqual({
        id: 'uuid-corolla',
        marca: 'Toyota',
        modelo: 'Corolla SEG',
        color: '',
        combustible: '',
        transmision: '',
        ubicacion: 'Resistencia, Chaco',
        anio: 2022,
        kilometros: 45000,
        precio: 24000,
        precio_ars: 28000000,
        descripcion: 'Impecable estado',
        estado: 'Usado',
        tipo_vehiculo: 'auto',
        fotos: ['https://photos.example/foto1.jpg', 'https://photos.example/foto2.jpg'],
        fotos_total: 5,
        hasMultiplePhotos: true,
        primaryPhoto: 'https://photos.example/foto1.jpg',
      });
    });

    it('conserva el tipo persistido para el formulario de edición', () => {
      expect(normalizeAutoRow({ id: 'moto-1', tipo_vehiculo: 'moto' }).tipo_vehiculo).toBe('moto');
    });

    it('aplica la regla de dominio: si estado es "Nuevo" y kilometraje es null/undefined, asigna 0 km', () => {
      const row = {
        id: 'uuid-yaris-0km',
        marca: 'Toyota',
        modelo: 'Yaris XS',
        anio: 2026,
        kilometros: null,
        precio: 21000,
        precio_ars: null,
        estado: 'Nuevo',
        fotos: ['https://photos.example/yaris.jpg'],
      };

      const normalized = normalizeAutoRow(row);
      expect(normalized.kilometros).toBe(0);
      expect(normalized.estado).toBe('Nuevo');
    });

    it('calcula fotos_total como el máximo entre el recuento reportado y la longitud real de fotos', () => {
      const row = {
        id: 'uuid-ranger',
        marca: 'Ford',
        modelo: 'Ranger',
        estado: 'Usado',
        fotos: ['https://photos.example/1.jpg', 'https://photos.example/2.jpg', 'https://photos.example/3.jpg'],
        fotos_total: 1, // incongruente, pero debe protegerse
      };

      const normalized = normalizeAutoRow(row);
      expect(normalized.fotos_total).toBe(3);
      expect(normalized.hasMultiplePhotos).toBe(true);
    });

    it('maneja un vehículo sin fotos sin romper primaryPhoto ni hasMultiplePhotos', () => {
      const row = {
        id: 'uuid-sin-fotos',
        marca: 'Fiat',
        modelo: 'Cronos',
        estado: 'Usado',
        fotos: [],
      };

      const normalized = normalizeAutoRow(row);
      expect(normalized.fotos).toEqual([]);
      expect(normalized.fotos_total).toBe(0);
      expect(normalized.hasMultiplePhotos).toBe(false);
      expect(normalized.primaryPhoto).toBeUndefined();
    });

    it('preserva fechas administrativas sin agregarlas a los vehículos públicos', () => {
      const rowWithDeleted = {
        id: 'uuid-con-deleted',
        marca: 'Toyota',
        modelo: 'Hilux',
        estado: 'Usado',
        fotos: [],
        deleted_at: '2026-09-20T14:30:00.000Z',
      };
      const normalizedWith = normalizeAutoRow(rowWithDeleted);
      expect(normalizedWith.deleted_at).toBe('2026-09-20T14:30:00.000Z');

      const rowWithoutDeleted = {
        id: 'uuid-sin-deleted',
        marca: 'Toyota',
        modelo: 'Hilux',
        estado: 'Usado',
        fotos: [],
      };
      const normalizedWithout = normalizeAutoRow(rowWithoutDeleted);
      expect(normalizedWithout).not.toHaveProperty('deleted_at');
      expect(normalizedWithout).not.toHaveProperty('sold_at');
      expect(normalizeAutoRow({ ...rowWithoutDeleted, sold_at: '2026-10-01T12:00:00Z' }).sold_at).toBe('2026-10-01T12:00:00Z');
    });

    it('normaliza correctamente color, combustible, transmision y asigna fallback de ubicacion', () => {
      const row = {
        id: 'uuid-specs',
        marca: 'Volkswagen',
        modelo: 'Taos',
        color: 'Gris Plata',
        combustible: 'Nafta',
        transmision: 'Automática',
        ubicacion: '',
      };

      const normalized = normalizeAutoRow(row);
      expect(normalized.color).toBe('Gris Plata');
      expect(normalized.combustible).toBe('Nafta');
      expect(normalized.transmision).toBe('Automática');
      expect(normalized.ubicacion).toBe('Resistencia, Chaco');
    });
  });
});
