import { findPhotoBase, parsePhotoBase } from '../../shared/photoBase.js';
import { getThumbnailUrl, THUMBNAIL_SIZE, LEGACY_THUMBNAIL_QUALITY } from '../../shared/photoVariants.js';

export function createVehiclePhotoUrls(primary?: string, aliases: readonly string[] = [], optimizeLegacy = false) {
  const base = primary?.trim() ? parsePhotoBase(primary) : null;
  const legacyBases = aliases.filter(value => value.trim()).map(parsePhotoBase);
  const bases = base ? [base, ...legacyBases] : [];

  function displayUrl(source: string): string;
  function displayUrl(source: string | undefined): string | undefined;
  function displayUrl(source: string | undefined): string | undefined {
    if (!base || !legacyBases.length || !source?.startsWith('https://')) return source;
    try {
      const url = new URL(source);
      if (url.username || url.password || url.search || url.hash) return source;
      const matched = findPhotoBase(url, bases);
      if (matched && matched !== base) {
        const key = url.pathname.slice(matched.pathname.length);
        if (key.startsWith('autos/') && key.length > 'autos/'.length && !key.includes('%') && !key.includes('..')) {
          return base.href + key;
        }
      }
    } catch { /* No modificar una referencia que no pertenece al bucket configurado. */ }
    return source;
  }
  function thumbnail(source: string) {
    const original = displayUrl(source);
    const paired = getThumbnailUrl(original);
    if (paired) return paired;
    if (optimizeLegacy && base && original.startsWith(base.href + 'autos/')) {
      const url = new URL(original);
      if (!url.search && !url.hash && url.pathname.startsWith(base.pathname + 'autos/')) {
        const params = new URLSearchParams({ url: url.href, w: String(THUMBNAIL_SIZE), q: String(LEGACY_THUMBNAIL_QUALITY) });
        return '/_vercel/image?' + params;
      }
    }
    return original;
  }
  return { original: displayUrl, thumbnail };
}

// Las referencias persistidas identifican el original y su historial.
// Resolver la variante sólo en el límite de presentación o precarga.
export const vehiclePhotoUrls = createVehiclePhotoUrls(
  import.meta.env.VITE_R2_PUBLIC_URL,
  import.meta.env.VITE_R2_LEGACY_PUBLIC_URLS as unknown as string[] | undefined,
  import.meta.env.VITE_OPTIMIZE_LEGACY_PHOTOS === 'true',
);
