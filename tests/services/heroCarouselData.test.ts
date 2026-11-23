import { describe, it, expect } from 'vitest';
import { sanitizeHeroCars } from '../../src/components/HeroCarousel.jsx';

describe('heroCarouselData - Hero Carousel Data Contracts & Sanitization', () => {

  it('filters out duplicated cars strictly by id to prevent slide superposition', () => {
    const rawCars = [
      { id: 'uuid-1', marca: 'Renault', modelo: 'Alaskan' },
      { id: 'uuid-1', marca: 'Renault', modelo: 'Alaskan' }, // Duplicado idéntico
      { id: 'uuid-2', marca: 'Toyota', modelo: 'Hilux' },
      { id: 'uuid-3', marca: 'Ford', modelo: 'Ranger' },
      { id: 'uuid-2', marca: 'Toyota', modelo: 'Hilux' }, // Duplicado
    ];

    const sanitized = sanitizeHeroCars(rawCars);
    expect(sanitized).toHaveLength(3);
    expect(sanitized.map((c) => c.id)).toEqual(['uuid-1', 'uuid-2', 'uuid-3']);
  });

  it('enforces loop constraint only when >= 3 unique cars exist', () => {
    expect(sanitizeHeroCars([]).length >= 3).toBe(false);
    expect(sanitizeHeroCars([{ id: '1' }]).length >= 3).toBe(false);
    expect(sanitizeHeroCars([{ id: '1' }, { id: '2' }]).length >= 3).toBe(false);
    expect(sanitizeHeroCars([{ id: '1' }, { id: '2' }, { id: '3' }]).length >= 3).toBe(true);
    expect(sanitizeHeroCars([{ id: '1' }, { id: '1' }, { id: '2' }]).length >= 3).toBe(false);
  });

  it('preserves car attributes intact without property leakage', () => {
    const car = {
      id: 'uuid-alaskan',
      marca: 'Renault',
      modelo: 'Alaskan Intens CVT 4x2 AT',
      anio: 2026,
      fotos: ['https://photos.example/foto1.jpg'],
    };

    const sanitized = sanitizeHeroCars([car]);
    expect(sanitized[0].marca).toBe('Renault');
    expect(sanitized[0].modelo).toBe('Alaskan Intens CVT 4x2 AT');
    expect(sanitized[0].anio).toBe(2026);
    expect(sanitized[0].fotos[0]).toBe('https://photos.example/foto1.jpg');
  });
});
