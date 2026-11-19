// Only this explicit filename contract guarantees that both files exist.
// Existing photos keep their original URL and never trigger guessed requests.
const UUID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
const FULL_KEY = new RegExp(`^autos/(?:uploads|${UUID})/foto-${UUID}-full\\.(webp|jpg|png)$`, 'i');

export function getThumbnailKey(key: unknown) {
  return typeof key === 'string' && FULL_KEY.test(key) ? key.replace(/-full\./i, '-thumb.') : null;
}

export function getThumbnailUrl(source: unknown) {
  if (typeof source !== 'string') return null;
  try {
    const url = new URL(source);
    if (!['http:', 'https:'].includes(url.protocol) || url.search || url.hash) return null;
    const start = url.pathname.lastIndexOf('/autos/');
    if (start < 0) return null;
    const thumbnailKey = getThumbnailKey(url.pathname.slice(start + 1));
    if (!thumbnailKey) return null;
    url.pathname = `${url.pathname.slice(0, start + 1)}${thumbnailKey}`;
    return url.href;
  } catch {
    return null;
  }
}

export function getPhotoSrcSet(source?: string | null) {
  const thumbnail = getThumbnailUrl(source);
  return thumbnail ? `${thumbnail} 640w, ${source} 1600w` : undefined;
}

export function isThumbnailPhotoUrl(source: unknown) {
  return typeof source === 'string' && /-thumb\.(?:webp|jpg|png)$/i.test(source) &&
    Boolean(getThumbnailUrl(source.replace(/-thumb\.(webp|jpg|png)$/i, '-full.$1')));
}
