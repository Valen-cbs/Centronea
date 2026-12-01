import { expect, it, vi } from 'vitest';
import { FULL_CROP, cropDimensions, fitCrop, loadPhotoPreview, moveCrop } from '../../src/lib/photoEditor.js';

vi.mock('../../src/lib/photoDisplayUrl.js', async importOriginal => {
  const module = await importOriginal<typeof import('../../src/lib/photoDisplayUrl.js')>();
  return { ...module, vehiclePhotoUrls: module.createVehiclePhotoUrls('https://photos.example', ['https://legacy.example/vehicles']) };
});

it('abre el recorte de una foto histórica por el dominio vigente sin exigir CORS a la vista previa', async () => {
  class PreviewImage {
    crossOrigin = null;
    src = '';
    onload?: () => void;

    constructor() {
      queueMicrotask(() => this.onload?.());
    }
  }

  vi.stubGlobal('Image', PreviewImage);
  try {
    const preview = await loadPhotoPreview('https://legacy.example/vehicles/autos/photo.webp');
    expect(preview.src).toBe('https://photos.example/autos/photo.webp');
    expect(preview.crossOrigin).toBeNull();
  } finally {
    vi.unstubAllGlobals();
  }
});

it('centra un recorte cuadrado sobre fotos horizontales y verticales', () => {
  expect(fitCrop(1, 1600, 1200)).toEqual({ x: .125, y: 0, width: .75, height: 1 });
  expect(fitCrop(1, 1200, 1600)).toEqual({ x: 0, y: .125, width: 1, height: .75 });
});
it('limita movimiento y esquinas al área de la foto', () => {
  const crop = { x: .1, y: .1, width: .5, height: .5 };
  expect(moveCrop(crop, 2, -2)).toMatchObject({ x: .5, y: 0 });
  expect(moveCrop(crop, -2, -2, 'nw')).toEqual({ x: 0, y: 0, width: .6, height: .6 });
  expect(moveCrop(crop, 2, 2, 'se')).toEqual({ x: .1, y: .1, width: .9, height: .9 });
});
it('mantiene la proporción al reducir un recorte y no amplía la imagen', () => {
  const crop = moveCrop({ x: .2, y: .2, width: .6, height: .6 }, -.2, 0, 'se', 1);
  expect(crop.width).toBeCloseTo(crop.height);
  const image = { naturalWidth: 2400, naturalHeight: 1600 };
  expect(cropDimensions(image, FULL_CROP, 900)).toEqual({ width: 900, height: 600 });
  expect(cropDimensions(image, FULL_CROP, 8000)).toEqual({ width: 1600, height: 1067 });
  expect(cropDimensions(image, { x: 0, y: 0, width: .1, height: .1 }, 8000)).toEqual({ width: 240, height: 160 });
});
