const MAX_IMAGE_SIZE = 1600;
export { THUMBNAIL_SIZE } from '../../shared/photoVariants.js';
export const MAX_TARGET_BYTES = 700 * 1024;
export const INITIAL_QUALITY = 0.82;
export const MIN_QUALITY = 0.60;
export const QUALITY_STEP = 0.08;

export function getScaledDimensions(width: number, height: number, maxSize = MAX_IMAGE_SIZE) {
  const largestSide = Math.max(width, height);
  if (!largestSide || largestSide <= maxSize) {
    return { width, height };
  }

  const scale = maxSize / largestSide;
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}
