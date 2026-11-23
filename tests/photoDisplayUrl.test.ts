import { describe, expect, it } from 'vitest';
import { createPhotoDisplayUrl } from '../src/lib/photoDisplayUrl.js';

describe('origen de visualización de fotos', () => {
  const displayUrl = createPhotoDisplayUrl('https://photos.example/vehicles', ['https://old.example/archived/']);

  it('sirve la misma clave histórica por el dominio configurado', () => {
    const stored = 'https://old.example/archived/autos/old-photo.webp';
    expect(displayUrl(stored)).toBe('https://photos.example/vehicles/autos/old-photo.webp');
    expect(stored).toBe('https://old.example/archived/autos/old-photo.webp');
  });

  it.each([
    'https://photos.example/vehicles/autos/current.webp',
    'https://outside.example/archived/autos/photo.webp',
    'https://old.example/archived/other/photo.webp',
    'https://old.example/archived/autos/photo.webp?access=1',
    'blob:https://app.example/preview',
    undefined,
  ])('conserva una referencia que no corresponde al alias de fotos (%s)', value => {
    expect(displayUrl(value)).toBe(value);
  });
});
