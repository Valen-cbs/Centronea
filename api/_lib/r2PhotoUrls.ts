import { HttpError } from './httpError.ts';

import { findPhotoBase, parsePhotoBase } from '../../shared/photoBase.ts';

function photoBases() {
  try {
    return [process.env.R2_PUBLIC_URL, ...(process.env.R2_LEGACY_PUBLIC_URLS || '').split(',')]
      .filter((value): value is string => Boolean(value?.trim())).map(parsePhotoBase);
  } catch {
    throw new HttpError(503, 'Almacenamiento no configurado.');
  }
}

export function resolveR2Photo(value: string, { vehicleOnly = true } = {}): { key: string; urls: string[] } | null {
  let url: URL;
  try { url = new URL(value); } catch { throw new HttpError(400, 'URL de imagen inválida.'); }
  const bases = photoBases();
  const base = findPhotoBase(url, bases);
  if (!base) return null;
  const key = url.pathname.slice(base.pathname.length);
  if (url.username || url.password || url.search || url.hash || !key || key.startsWith('/') || key.includes('..') || key.includes('%') ||
      (vehicleOnly && (!key.startsWith('autos/') || key.length <= 'autos/'.length))) {
    throw new HttpError(400, 'Ruta de imagen inválida.');
  }
  return { key, urls: [...new Set([...bases.map(candidate => `${candidate.origin}${candidate.pathname}${key}`), url.href])] };
}

export function getPhotoReferenceAliases(value: string) {
  if (!process.env.R2_LEGACY_PUBLIC_URLS) return [value];
  return [...new Set([value, ...(resolveR2Photo(value)?.urls ?? [])])];
}

export function publishedPhotoUrl(value: string): string {
  if (!process.env.R2_LEGACY_PUBLIC_URLS) return value;
  try { return resolveR2Photo(value)?.urls[0] ?? value; } catch { return value; }
}
