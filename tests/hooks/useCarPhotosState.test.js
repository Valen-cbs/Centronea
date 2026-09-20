import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { normalizeExistingPhotos } from '../../src/hooks/useCarPhotosState.js';

describe('useCarPhotosState - Gestión Aislada de Fotos y Previews', () => {
  beforeEach(() => {
    vi.stubGlobal('URL', {
      createObjectURL: vi.fn((file) => `blob:http://localhost/${file.name || 'test'}`),
      revokeObjectURL: vi.fn(),
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  describe('normalizeExistingPhotos', () => {
    it('retorna array vacío ante lista vacía o null', () => {
      expect(normalizeExistingPhotos([])).toEqual([]);
      expect(normalizeExistingPhotos(null)).toEqual([]);
      expect(normalizeExistingPhotos(undefined)).toEqual([]);
    });

    it('normaliza URLs string a objetos con id único y url', () => {
      const urls = [
        'https://r2.dev/foto1.jpg',
        'https://r2.dev/foto2.webp',
      ];

      const result = normalizeExistingPhotos(urls);
      expect(result).toHaveLength(2);
      expect(result[0].url).toBe('https://r2.dev/foto1.jpg');
      expect(result[0].id).toContain('photo-0-');
      expect(result[1].url).toBe('https://r2.dev/foto2.webp');
      expect(result[1].id).toContain('photo-1-');
    });

    it('soporta objetos con propiedad url y descarta entradas vacías', () => {
      const mixed = [
        { url: 'https://r2.dev/auto.jpg' },
        null,
        '',
        'https://r2.dev/segunda.jpg',
      ];

      const result = normalizeExistingPhotos(mixed);
      expect(result).toHaveLength(2);
      expect(result[0].url).toBe('https://r2.dev/auto.jpg');
      expect(result[1].url).toBe('https://r2.dev/segunda.jpg');
    });
  });
});

