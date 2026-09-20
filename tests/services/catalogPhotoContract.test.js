import { describe, it, expect } from 'vitest';

describe('catalogPhotoContract - Photo Loading & Prefetch Strategy Contract', () => {
  it('does NOT trigger secondary photo requests when car already has all photos (e.g. 3 of 3)', () => {
    const car = {
      id: 'car-123',
      marca: 'Toyota',
      modelo: 'Corolla',
      fotos: ['url1', 'url2', 'url3'],
      fotos_total: 3,
    };

    // Condición de prefetch en CarCard:
    // !hasMultiplePhotos || photos.length >= auto.fotos_total || isLoadingPhotos
    const hasMultiplePhotos = car.fotos_total > 1;
    const isComplete = car.fotos.length >= car.fotos_total;
    const shouldFetch = hasMultiplePhotos && !isComplete;

    expect(shouldFetch).toBe(false);
  });

  it('triggers secondary photo requests ONLY when car has more photos than provided in initial catalog', () => {
    const car = {
      id: 'car-456',
      marca: 'Renault',
      modelo: 'Alaskan',
      fotos: ['url1', 'url2', 'url3'],
      fotos_total: 12, // Tiene 12 fotos en total pero el catálogo trajo las 3 iniciales
    };

    const hasMultiplePhotos = car.fotos_total > 1;
    const isComplete = car.fotos.length >= car.fotos_total;
    const shouldFetch = hasMultiplePhotos && !isComplete;

    expect(shouldFetch).toBe(true);
  });

  it('does NOT trigger prefetch for single-photo cars', () => {
    const car = {
      id: 'car-789',
      fotos: ['url1'],
      fotos_total: 1,
    };

    const hasMultiplePhotos = car.fotos_total > 1;
    const isComplete = car.fotos.length >= car.fotos_total;
    const shouldFetch = hasMultiplePhotos && !isComplete;

    expect(shouldFetch).toBe(false);
  });
});
