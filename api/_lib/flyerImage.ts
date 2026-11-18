import { HttpError } from './httpError.ts';

export const MAX_FLYER_IMAGE_BYTES = 8 * 1024 * 1024;

// Sólo se descargan objetos del almacenamiento configurado. Sin redirecciones,
// credenciales en URL ni destinos controlados por el contenido de la tabla.
export function validateFlyerImageUrl(value: string): string {
  const publicBase = process.env.R2_PUBLIC_URL;
  if (!publicBase) throw new HttpError(503, 'Almacenamiento no configurado.');
  let base;
  let url;
  try {
    base = new URL(`${publicBase.replace(/\/$/, '')}/`);
    url = new URL(value);
  } catch {
    throw new HttpError(400, 'URL de imagen inválida.');
  }
  if (base.protocol !== 'https:' || url.protocol !== 'https:' || url.origin !== base.origin ||
      !url.pathname.startsWith(base.pathname) || url.username || url.password || url.search || url.hash) {
    throw new HttpError(400, 'La imagen debe pertenecer al almacenamiento configurado.');
  }
  return url.href;
}

export async function fetchImageBuffer(value: string, signal?: AbortSignal | null) {
  const url = validateFlyerImageUrl(value);
  const timeout = AbortSignal.timeout(10000);
  const requestSignal = signal ? AbortSignal.any([signal, timeout]) : timeout;
  const response = await fetch(url, { signal: requestSignal, redirect: 'error' });
  const mimeType = (response.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
  if (!response.ok || !['image/jpeg', 'image/png', 'image/webp'].includes(mimeType) ||
      Number(response.headers.get('content-length')) > MAX_FLYER_IMAGE_BYTES || !response.body) {
    await response.body?.cancel();
    throw new HttpError(400, 'No se pudo leer una imagen válida dentro del límite permitido.');
  }
  const reader = response.body.getReader();
  const chunks: Buffer[] = [];
  let size = 0;
  try {
    while (true) {
      requestSignal.throwIfAborted();
      const { done, value: chunk } = await reader.read();
      if (done) break;
      size += chunk.byteLength;
      if (size > MAX_FLYER_IMAGE_BYTES) throw new HttpError(413, 'La imagen es demasiado grande.');
      chunks.push(Buffer.from(chunk));
    }
    if (!size) throw new HttpError(400, 'La imagen está vacía.');
    return { buffer: Buffer.concat(chunks, size), mimeType };
  } finally {
    await reader.cancel();
    reader.releaseLock();
  }
}
