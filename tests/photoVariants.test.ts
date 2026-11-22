import { expect, it } from 'vitest';
import { getPhotoSrcSet, getThumbnailKey, getThumbnailUrl, isThumbnailPhotoUrl } from '../shared/photoVariants.js';

const filename = 'foto-00000000-0000-4000-8000-000000000001-full.webp';
const url = `https://photos.example/base/autos/uploads/${filename}`;
it('derives only explicit new companions, including a configured public path prefix', () => {
  const thumbnail = url.replace('-full.', '-thumb.');
  expect(getThumbnailUrl(url)).toBe(thumbnail);
  expect(getThumbnailKey(`autos/uploads/${filename}`)).toBe(`autos/uploads/${filename.replace('-full.', '-thumb.')}`);
  expect(getPhotoSrcSet(url)).toBe(`${thumbnail} 640w, ${url} 1600w`);
  expect(isThumbnailPhotoUrl(thumbnail)).toBe(true);
});

it.each([
  'https://photos.example/autos/foto-old.webp',
  'https://photos.example/autos/uploads/foto-old-full.webp',
  `${url}?version=1`, `${url}#fragment`, null, 'blob:preview',
])('does not guess variants for legacy or noncanonical URL %s', source => {
  expect(getThumbnailUrl(source)).toBeNull();
  expect(getPhotoSrcSet(source)).toBeUndefined();
});
