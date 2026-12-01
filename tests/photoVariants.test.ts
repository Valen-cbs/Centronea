import { expect, it } from 'vitest';
import { getThumbnailKey, getThumbnailUrl, isThumbnailPhotoUrl, LEGACY_THUMBNAIL_QUALITY, THUMBNAIL_SIZE } from '../shared/photoVariants.js';

import { config } from '../vercel.ts';

it('admits the variant requested by the browser in the deployment configuration', () => {
  expect(config.images?.sizes).toEqual([THUMBNAIL_SIZE]);
  expect(config.images?.qualities).toEqual([LEGACY_THUMBNAIL_QUALITY]);
});

const filename = 'foto-00000000-0000-4000-8000-000000000001-full.webp';
const url = `https://photos.example/base/autos/uploads/${filename}`;
it('derives only explicit new companions, including a configured public path prefix', () => {
  const thumbnail = url.replace('-full.', '-thumb.');
  expect(getThumbnailUrl(url)).toBe(thumbnail);
  expect(getThumbnailKey(`autos/uploads/${filename}`)).toBe(`autos/uploads/${filename.replace('-full.', '-thumb.')}`);
  expect(isThumbnailPhotoUrl(thumbnail)).toBe(true);
});

it.each([
  'https://photos.example/autos/foto-old.webp',
  'https://photos.example/autos/uploads/foto-old-full.webp',
  `${url}?version=1`, `${url}#fragment`, null, 'blob:preview',
])('does not guess variants for legacy or noncanonical URL %s', source => {
  expect(getThumbnailUrl(source)).toBeNull();
});
