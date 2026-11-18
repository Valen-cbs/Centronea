import { api } from './apiClient.js';
import { compressImageInWorker } from './imageCompressionWorker.js';

// Configuración de optimización visual
const MAX_IMAGE_SIZE = 1600; // Máximo ancho/alto en píxeles (ideal para pantallas 4K y retina)
const THUMBNAIL_SIZE = 640;
const INITIAL_QUALITY = 0.82; // Calidad inicial equilibrada
const MAX_TARGET_BYTES = 700 * 1024; // Límite estricto recomendado: ~700 KB (la mayoría quedará en 200-350 KB)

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

function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error ?? new Error('No se pudo leer la imagen.'));
    reader.readAsDataURL(file);
  });
}

function loadImage(dataUrl) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('No se pudo procesar la imagen.'));
    image.src = dataUrl;
  });
}

function getScaledDimensions(width, height, maxSize = MAX_IMAGE_SIZE) {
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

function estimateDataUrlSize(dataUrl) {
  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx === -1) return dataUrl.length;
  const base64Len = dataUrl.length - (commaIdx + 1);
  return Math.round((base64Len * 3) / 4);
}

/** El encoder asíncrono evita bloquear los gestos y el pintado de la interfaz. */
async function encodeCanvas(canvas, type, quality) {
  if (typeof canvas.toBlob !== 'function') return canvas.toDataURL(type, quality);
  const blob = await new Promise((/** @type {(value: Blob | null) => void} */ resolve) => canvas.toBlob(resolve, type, quality));
  if (!blob) throw new Error('No se pudo procesar la imagen.');
  return blob;
}

const encodedSize = value => typeof value === 'string' ? estimateDataUrlSize(value) : value.size;
const encodedDataUrl = value => typeof value === 'string' ? value : readFileAsDataUrl(value);

/**
 * Comprime y optimiza la imagen adaptativamente en el cliente:
 * 1. Redimensiona a un máximo de 1600px.
 * 2. Convierte preferentemente a WebP (con fallback a JPEG).
 * 3. Si supera el tamaño ideal, reduce calidad gradualmente hasta que sea liviana.
 * 4. Genera una miniatura para tarjetas sin volver a decodificar el archivo.
 */
async function compressImageVariants(file) {
  if (typeof document === 'undefined') return { dataUrl: await readFileAsDataUrl(file) };
  const outputType = isWebpSupported ? 'image/webp' : 'image/jpeg';
  const prepared = await compressImageInWorker(file, outputType).catch(() => null);
  if (prepared) {
    const [dataUrl, thumbnailDataUrl] = await Promise.all([
      readFileAsDataUrl(prepared.image), readFileAsDataUrl(prepared.thumbnail),
    ]);
    return { dataUrl, thumbnailDataUrl };
  }
  let dataUrl;
  let objectUrl;
  try {
    let source = file.preview;
    if (!source && file instanceof Blob && typeof URL.createObjectURL === 'function') {
      objectUrl = URL.createObjectURL(file);
      source = objectUrl;
    }
    if (!source) source = await readFileAsDataUrl(file);
    const image = await loadImage(source);
    const { width, height } = getScaledDimensions(image.naturalWidth, image.naturalHeight);
    
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d', { alpha: false });

    if (!context) {
      return { dataUrl: await readFileAsDataUrl(file) };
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
    let result = alreadyOptimized ? file : await encodeCanvas(canvas, outputType, quality);
    let estimatedSize = encodedSize(result);

    // Ajuste adaptativo: si supera el límite objetivo, bajamos calidad progresivamente
    while (estimatedSize > MAX_TARGET_BYTES && quality > 0.60) {
      quality -= 0.08;
      result = await encodeCanvas(canvas, outputType, quality);
      estimatedSize = encodedSize(result);
    }
    dataUrl = await encodedDataUrl(result);

    const thumbnailDimensions = getScaledDimensions(width, height, THUMBNAIL_SIZE);
    const thumbnailCanvas = document.createElement('canvas');
    thumbnailCanvas.width = thumbnailDimensions.width;
    thumbnailCanvas.height = thumbnailDimensions.height;
    const thumbnailContext = thumbnailCanvas.getContext('2d', { alpha: false });
    if (!thumbnailContext) return { dataUrl };
    thumbnailContext.drawImage(canvas, 0, 0, thumbnailCanvas.width, thumbnailCanvas.height);
    return { dataUrl, thumbnailDataUrl: await encodedDataUrl(await encodeCanvas(thumbnailCanvas, outputType, INITIAL_QUALITY)) };
  } catch {
    return { dataUrl: dataUrl || await readFileAsDataUrl(file) };
  } finally {
    if (objectUrl) URL.revokeObjectURL(objectUrl);
  }
}

function isBlobUrl(url) {
  return typeof url === 'string' && /^blob:/i.test(url.trim());
}

export async function uploadCarImages(files = [], autoId = null) {
  const urls = [];
  for (let index = 0; index < files.length; index += 3) {
    const results = await Promise.allSettled(files.slice(index, index + 3).map(async file => {
      const images = await compressImageVariants(file);
      return (await api.post('/api/upload', { ...images, autoId })).url;
    }));
    for (const result of results) if (result.status === 'fulfilled') urls.push(result.value);
    const failure = results.find(result => result.status === 'rejected');
    if (failure) {
      try { await removeCarImages(urls); } catch { failure.reason.message += ' Quedaron fotos pendientes de limpieza.'; }
      throw failure.reason;
    }
  }
  return urls;
}

export async function removeCarImages(urls = []) {
  if (!Array.isArray(urls) || !urls.length) return;

  const remoteUrls = [];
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

