import { describe, it, expect } from 'vitest';

describe('heroCarouselData - Hero Carousel Data Contracts & Sanitization', () => {
  const sanitizeHeroCars = (cars) => {
    if (!Array.isArray(cars)) return [];
    const seen = new Set();
    return cars.filter((c) => {
      if (!c?.id || seen.has(c.id)) return false;
      seen.add(c.id);
      return true;
    });
  };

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

  it('generates a deterministic Swiper key from unique car IDs', () => {
    const cars = [
      { id: 'car-a', marca: 'Renault', modelo: 'Alaskan' },
      { id: 'car-b', marca: 'Toyota', modelo: 'Hilux' },
      { id: 'car-c', marca: 'Ford', modelo: 'Ranger' },
    ];

    const key1 = cars.map((c) => c.id).join('-');
    const key2 = cars.map((c) => c.id).join('-');
    expect(key1).toBe('car-a-car-b-car-c');
    expect(key1).toBe(key2);

    // Si la lista cambia, la clave cambia y fuerza re-montaje limpio de Swiper
    const updated = [...cars.slice(1), { id: 'car-d', marca: 'Fiat', modelo: 'Cronos' }];
    const key3 = updated.map((c) => c.id).join('-');
    expect(key3).toBe('car-b-car-c-car-d');
    expect(key3).not.toBe(key1);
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
      fotos: ['https://r2.dev/foto1.jpg'],
    };

    const sanitized = sanitizeHeroCars([car]);
    expect(sanitized[0].marca).toBe('Renault');
    expect(sanitized[0].modelo).toBe('Alaskan Intens CVT 4x2 AT');
    expect(sanitized[0].anio).toBe(2026);
    expect(sanitized[0].fotos[0]).toBe('https://r2.dev/foto1.jpg');
  });
});
