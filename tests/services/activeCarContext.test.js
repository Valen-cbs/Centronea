/**
 * @vitest-environment happy-dom
 */
import { describe, it, expect, beforeEach } from 'vitest';
import {
  extractCarIdFromPath,
  resolveActiveCar,
  generateContextualGreeting,
  getContextualSuggestions,
  DEFAULT_GREETING,
} from '../../src/lib/activeCarContext.js';
import { saveCatalogSnapshot } from '../../src/lib/catalogCache.js';

describe('activeCarContext Unit Tests', () => {
  beforeEach(() => {
    window.localStorage?.clear();
    window.sessionStorage?.clear();
  });

  describe('extractCarIdFromPath', () => {
    it('returns null for non-car routes', () => {
      expect(extractCarIdFromPath('/')).toBeNull();
      expect(extractCarIdFromPath('/login')).toBeNull();
      expect(extractCarIdFromPath('/admin')).toBeNull();
      expect(extractCarIdFromPath('')).toBeNull();
      expect(extractCarIdFromPath(null)).toBeNull();
    });

    it('extracts car id properly from /auto/:id and sub-paths', () => {
      expect(extractCarIdFromPath('/auto/toyota-corolla-123')).toBe('toyota-corolla-123');
      expect(extractCarIdFromPath('/auto/12345/fotos')).toBe('12345');
      expect(extractCarIdFromPath('/auto/uuid-1?ref=hero')).toBe('uuid-1');
    });
  });

  describe('resolveActiveCar', () => {
    it('returns null when pathname is not /auto/:id', () => {
      expect(resolveActiveCar('/')).toBeNull();
    });

    it('returns normalized car from location.state if matching id', () => {
      const state = {
        auto: {
          id: 'car-state-1',
          marca: 'Toyota',
          modelo: 'Corolla',
          anio: 2022,
          precio: 18000,
        },
      };

      const result = resolveActiveCar('/auto/car-state-1', state);
      expect(result).toBeDefined();
      expect(result.id).toBe('car-state-1');
      expect(result.marca).toBe('Toyota');
      expect(result.modelo).toBe('Corolla');
    });

    it('resolves car from catalog snapshot cache in 0ms when state is null', () => {
      const mockInventory = [
        { id: 'snap-1', marca: 'Chevrolet', modelo: 'Cruze', anio: 2021, precio: 15000 },
      ];
      saveCatalogSnapshot(mockInventory, 1);

      const result = resolveActiveCar('/auto/snap-1');
      expect(result).toBeDefined();
      expect(result.id).toBe('snap-1');
      expect(result.marca).toBe('Chevrolet');
      expect(result.modelo).toBe('Cruze');
    });

    it('falls back to { id } if car not yet in local cache', () => {
      const result = resolveActiveCar('/auto/unknown-id');
      expect(result).toEqual({ id: 'unknown-id' });
    });
  });

  describe('generateContextualGreeting', () => {
    it('returns DEFAULT_GREETING when no car or incomplete car is passed', () => {
      expect(generateContextualGreeting(null)).toBe(DEFAULT_GREETING);
      expect(generateContextualGreeting({})).toBe(DEFAULT_GREETING);
      expect(generateContextualGreeting({ id: '123' })).toBe(DEFAULT_GREETING);
    });

    it('generates personalized greeting with brand, model, and year when car is present', () => {
      const car = {
        marca: 'Volkswagen',
        modelo: 'Golf',
        anio: 2020,
      };

      const greeting = generateContextualGreeting(car);
      expect(greeting).toContain('CentroAI');
      expect(greeting).toContain('Volkswagen Golf 2020');
      expect(greeting).toContain('¿En qué te puedo orientar sobre este');
    });
  });

  describe('getContextualSuggestions', () => {
    it('returns default suggestions when no car is present', () => {
      const suggestions = getContextualSuggestions(null);
      expect(suggestions).toHaveLength(3);
      expect(suggestions[0]).toContain('¿Qué autos tienen disponibles?');
    });

    it('returns customized suggestions when car is viewed', () => {
      const car = { marca: 'Peugeot', modelo: '208' };
      const suggestions = getContextualSuggestions(car);
      expect(suggestions).toHaveLength(3);
      expect(suggestions[0]).toContain('208');
      expect(suggestions[1]).toContain('permuta');
      expect(suggestions[2]).toContain('visita');
    });
  });
});
