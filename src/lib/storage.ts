import { api } from './apiClient.js';
import { photoUploadReceiptSchema } from '../../shared/vehicleCommands.js';
import { compressImageInWorker } from './imageCompressionWorker.js';
import { createPhotoUploadQueue, type PhotoUploadCheckpoint, type PhotoUploadProgress } from '../services/photoUploadQueue.js';
import { UnconfirmedVehicleWrite } from '../services/vehicleMutationEffects.js';
import type { VehicleId } from '../types/catalog.js';
import { fitsPhotoTransport, MAX_EDITABLE_IMAGE_BYTES, PHOTO_BINARY_CONTENT_TYPE, PHOTO_MIME_TYPES, photoUploadHeaders } from '../../shared/photoUploadTransport.js';
import { measureAdminOperation } from './adminTiming.js';
import {
  getScaledDimensions,
  INITIAL_QUALITY,
  MAX_TARGET_BYTES,
  MIN_QUALITY,
  QUALITY_STEP,
  THUMBNAIL_SIZE,
} from './imageCompressionPolicy.js';

/**
 * Detecta si el navegador soporta exportar en formato moderno WebP vía Canvas.
 */
function checkWebpSupport() {
  if (typeof document === 'undefined') return false;
  try {
    const canvas = document.createElement('canvas');
    canvas.width = 1;
    canvas.height = 1;
    return canvas.toDataURL('image/webp').startsWith('data:image/webp');
  } catch {
    return false;
  }
}

const isWebpSupported = checkWebpSupport();

function readFileAsDataUrl(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') resolve(reader.result);
      else reject(new Error('No se pudo leer la imagen.'));
    };
    reader.onerror = () => reject(reader.error ?? new Error('No se pudo leer la imagen.'));
    reader.readAsDataURL(file);
  });
}

function loadImage(dataUrl: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('No se pudo procesar la imagen.'));
    image.src = dataUrl;
  });
}

function estimateDataUrlSize(dataUrl: string) {
  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx === -1) return dataUrl.length;
  const base64Len = dataUrl.length - (commaIdx + 1);
  return Math.round((base64Len * 3) / 4);
}

/** El encoder asíncrono evita bloquear los gestos y el pintado de la interfaz. */
async function encodeCanvas(canvas: HTMLCanvasElement, type: string, quality: number) {
  if (typeof canvas.toBlob !== 'function') return canvas.toDataURL(type, quality);
  const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, type, quality));
  if (!blob) throw new Error('No se pudo procesar la imagen.');
  return blob;
}

const encodedSize = (value: Blob | string) => typeof value === 'string' ? estimateDataUrlSize(value) : value.size;
const encodedDataUrl = (value: Blob | string) => typeof value === 'string' ? value : readFileAsDataUrl(value);

type PreviewableBlob = Blob & { preview?: string };
type PreparedPhotos = { image: Blob | string; thumbnail?: Blob | string };

/**
 * Comprime y optimiza la imagen adaptativamente en el cliente:
 * 1. Redimensiona a un máximo de 1600px.
 * 2. Convierte preferentemente a WebP (con fallback a JPEG).
 * 3. Si supera el tamaño ideal, reduce calidad gradualmente hasta que sea liviana.
 * 4. Genera una miniatura para tarjetas sin volver a decodificar el archivo.
 */
async function compressImageVariants(file: PreviewableBlob): Promise<PreparedPhotos> {
  if (typeof document === 'undefined') return { image: file };
  const outputType = isWebpSupported ? 'image/webp' : 'image/jpeg';
  const prepared = await compressImageInWorker(file, outputType).catch(() => null);
  if (prepared) return prepared;
  let result: Blob | string = file;
  let objectUrl;
  try {
    let source: string | undefined;
    if (file instanceof Blob && typeof URL.createObjectURL === 'function') {
      objectUrl = URL.createObjectURL(file);
      source = objectUrl;
    }
    if (!source) source = file.preview || await readFileAsDataUrl(file);
    const image = await loadImage(source);
    const { width, height } = getScaledDimensions(image.naturalWidth, image.naturalHeight);

    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d', { alpha: false });

    if (!context) {
      return { image: file };
    }

    canvas.width = width;
    canvas.height = height;

    // Fondo blanco para evitar transparencias accidentales
    context.fillStyle = '#FFFFFF';
    context.fillRect(0, 0, width, height);
    context.drawImage(image, 0, 0, width, height);
    let quality = INITIAL_QUALITY;
    const alreadyOptimized = file instanceof Blob && file.type === outputType && file.size <= MAX_TARGET_BYTES &&
      width === image.naturalWidth && height === image.naturalHeight;
    result = alreadyOptimized ? file : await encodeCanvas(canvas, outputType, quality);
    let estimatedSize = encodedSize(result);

    // Ajuste adaptativo: si supera el límite objetivo, bajamos calidad progresivamente
    while (estimatedSize > MAX_TARGET_BYTES && quality > MIN_QUALITY) {
      quality -= QUALITY_STEP;
      result = await encodeCanvas(canvas, outputType, quality);
      estimatedSize = encodedSize(result);
    }
    const thumbnailDimensions = getScaledDimensions(width, height, THUMBNAIL_SIZE);
    const thumbnailCanvas = document.createElement('canvas');
    thumbnailCanvas.width = thumbnailDimensions.width;
    thumbnailCanvas.height = thumbnailDimensions.height;
    const thumbnailContext = thumbnailCanvas.getContext('2d', { alpha: false });
    if (!thumbnailContext) return { image: result };
    thumbnailContext.drawImage(canvas, 0, 0, thumbnailCanvas.width, thumbnailCanvas.height);
    return { image: result, thumbnail: await encodeCanvas(thumbnailCanvas, outputType, INITIAL_QUALITY) };
  } catch {
    return { image: result };
  } finally {
    if (objectUrl) URL.revokeObjectURL(objectUrl);
  }
}

function isBlobUrl(url: unknown) {
  return typeof url === 'string' && /^blob:/i.test(url.trim());
}

const uploadPhotos = createPhotoUploadQueue({
  prepare: (file: PreviewableBlob) => measureAdminOperation('photo-prepare', () => compressImageVariants(file)),
  async send({ image, thumbnail }, { autoId, assertSession, operationId }: { autoId: VehicleId | null; assertSession?: () => void; operationId?: string }, index) {
    const reply = await measureAdminOperation('photo-upload', async () => {
      const tooLarge = 'La imagen es demasiado grande. Elegí una foto más liviana.';
      if (image instanceof Blob && PHOTO_MIME_TYPES.some(type => type === image.type) &&
        (!thumbnail || (thumbnail instanceof Blob && thumbnail.type === image.type))) {
        const body = thumbnail ? new Blob([image, thumbnail]) : image;
        if (body.size > MAX_EDITABLE_IMAGE_BYTES) throw new Error(tooLarge);
        assertSession?.();
        return api.post('/api/upload', undefined, { body, headers: {
          'Content-Type': PHOTO_BINARY_CONTENT_TYPE,
          [photoUploadHeaders.mimeType]: image.type,
          ...(thumbnail && { [photoUploadHeaders.fullLength]: String(image.size) }),
          ...(autoId !== null && { [photoUploadHeaders.autoId]: String(autoId) }),
          ...(operationId && { [photoUploadHeaders.operationId]: operationId, [photoUploadHeaders.operationIndex]: String(index) }),
        } });
      }

      const [dataUrl, thumbnailDataUrl] = await Promise.all([
        encodedDataUrl(image), thumbnail && encodedDataUrl(thumbnail),
      ]);
      if (!fitsPhotoTransport({ dataUrl, thumbnailDataUrl })) throw new Error(tooLarge);
      assertSession?.();
      return api.post('/api/upload', { dataUrl, thumbnailDataUrl, autoId, ...(operationId && { operation: { id: operationId, index } }) });
    });
    const result = photoUploadReceiptSchema.safeParse(reply);
    if (!result.success) throw new UnconfirmedVehicleWrite('No se pudo confirmar la subida de la imagen.');
    return result.data.url;
  },
  compensate: (urls, { assertSession }) => { assertSession?.(); return removeCarImages(urls); },
});

export const uploadCarImages = (files: PreviewableBlob[] = [], autoId: VehicleId | null = null,
  onProgress?: (progress: PhotoUploadProgress) => void, assertSession?: () => void,
  operation?: PhotoUploadCheckpoint & { id: string },
) => uploadPhotos(files, { autoId, assertSession, operationId: operation?.id }, onProgress, operation);

export async function removeCarImages(urls: unknown[] = []) {
  if (!Array.isArray(urls) || !urls.length) return;

  const remoteUrls: string[] = [];
  urls.forEach((url) => {
    if (typeof url === 'string') {
      const cleanUrl = url.trim();
      if (isBlobUrl(cleanUrl) && typeof URL !== 'undefined' && URL.revokeObjectURL) {
        URL.revokeObjectURL(cleanUrl);
      } else if (cleanUrl.startsWith('http://') || cleanUrl.startsWith('https://')) {
        remoteUrls.push(cleanUrl);
      }
    }
  });

  if (remoteUrls.length > 0) {
    for (let index = 0; index < remoteUrls.length; index += 50) {
      await api.delete('/api/upload', { urls: remoteUrls.slice(index, index + 50) });
    }
  }
}

