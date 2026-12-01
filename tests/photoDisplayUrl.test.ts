import { describe, expect, it } from 'vitest';
import { createVehiclePhotoUrls } from '../src/lib/photoDisplayUrl.js';

describe('origen de visualización de fotos', () => {
  const { original: displayUrl } = createVehiclePhotoUrls('https://photos.example/vehicles', ['https://old.example/archived/']);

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

describe('variantes de fotos de vehículos', () => {
  const current = 'https://photos.example/stock/';
  const previous = 'https://old.example/archive/';
  const urls = createVehiclePhotoUrls(current, [previous], true);

  it('usa la misma clave de caché para la misma miniatura desde ambos dominios', () => {
    const key = 'autos/uploads/foto-00000000-0000-4000-8000-000000000001-full.webp';
    expect(urls.original(previous + key)).toBe(current + key);
    expect(urls.thumbnail(previous + key)).toBe(current + key.replace('-full.', '-thumb.'));
    expect(urls.thumbnail(current + key)).toBe(urls.thumbnail(previous + key));
  });

  it('sirve la miniatura histórica por el optimizador sólo para fotos del bucket configurado', () => {
    const key = 'autos/inventario/foto-antigua.jpg';
    const original = new URL(key, current).href;
    const preview = new URL(urls.thumbnail(new URL(key, previous).href), 'https://app.example');
    expect(preview.pathname).toBe('/_vercel/image');
    expect(Object.fromEntries(preview.searchParams)).toEqual({ url: original, w: '640', q: '75' });
    expect(urls.thumbnail(original)).toBe(preview.pathname + preview.search);
    for (const source of ['blob:local', original + '?firma=1', 'https://other.example/' + key, current + 'otros/car.jpg']) {
      expect(urls.thumbnail(source)).toBe(source);
    }
    expect(createVehiclePhotoUrls(current).thumbnail(original)).toBe(original);
  });
});
