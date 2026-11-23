import { findPhotoBase, parsePhotoBase } from '../../shared/photoBase.js';
import { getThumbnailUrl } from '../../shared/photoVariants.js';

export function createPhotoDisplayUrl(primary?: string, aliases: readonly string[] = []) {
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
  return displayUrl;
}

// Las URLs de las fotos guardadas siguen identificando referencias e historial.
// Esta función se usa sólo cuando el navegador va a mostrar o descargar la imagen.
export const photoDisplayUrl = createPhotoDisplayUrl(
  import.meta.env.VITE_R2_PUBLIC_URL,
  import.meta.env.VITE_R2_LEGACY_PUBLIC_URLS as unknown as string[] | undefined,
);

export function catalogPhotoUrl(source: string) {
  const url = photoDisplayUrl(source);
  return getThumbnailUrl(url) ?? url;
}
