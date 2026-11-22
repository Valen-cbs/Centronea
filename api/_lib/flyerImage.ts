import { HttpError } from './httpError.ts';
import { resolveR2Photo } from './r2PhotoUrls.ts';

export const MAX_FLYER_IMAGE_BYTES = 8 * 1024 * 1024;
export class IneligibleFlyerImageError extends HttpError {}

// Sólo se descargan objetos del almacenamiento configurado. Sin redirecciones,
// credenciales en URL ni destinos controlados por el contenido de la tabla.
export function validateFlyerImageUrl(value: string): string {
  if (!process.env.R2_PUBLIC_URL) throw new HttpError(503, 'Almacenamiento no configurado.');
  try {
    const image = resolveR2Photo(value, { vehicleOnly: false });
    if (image) return image.urls[0];
  } catch (error) {
    if (!(error instanceof HttpError) || error.status !== 400) throw error;
    throw new IneligibleFlyerImageError(400, error.message);
  }
  throw new IneligibleFlyerImageError(400, 'La imagen debe pertenecer al almacenamiento configurado.');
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
    const ImageError = response.ok ? IneligibleFlyerImageError : HttpError;
    throw new ImageError(400, 'No se pudo leer una imagen válida dentro del límite permitido.');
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
      if (size > MAX_FLYER_IMAGE_BYTES) throw new IneligibleFlyerImageError(413, 'La imagen es demasiado grande.');
      chunks.push(Buffer.from(chunk));
    }
    if (!size) throw new IneligibleFlyerImageError(400, 'La imagen está vacía.');
    return { buffer: Buffer.concat(chunks, size), mimeType };
  } finally {
    await reader.cancel();
    reader.releaseLock();
  }
}
