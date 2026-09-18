import { api } from './apiClient.js';

// Configuración de optimización visual
const MAX_IMAGE_SIZE = 1600; // Máximo ancho/alto en píxeles (ideal para pantallas 4K y retina)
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

function getScaledDimensions(width, height) {
  const largestSide = Math.max(width, height);

  if (!largestSide || largestSide <= MAX_IMAGE_SIZE) {
    return { width, height };
  }

  const scale = MAX_IMAGE_SIZE / largestSide;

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

/**
 * Comprime y optimiza la imagen adaptativamente en el cliente:
 * 1. Redimensiona a un máximo de 1600px.
 * 2. Convierte preferentemente a WebP (con fallback a JPEG).
 * 3. Si supera el tamaño ideal, reduce calidad gradualmente hasta que sea liviana.
 */
async function compressImageToDataUrl(file) {
  const originalDataUrl = await readFileAsDataUrl(file);

  if (typeof document === 'undefined') {
    return originalDataUrl;
  }

  try {
    const image = await loadImage(originalDataUrl);
    const { width, height } = getScaledDimensions(image.naturalWidth, image.naturalHeight);
    
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d', { alpha: false });

    if (!context) {
      return originalDataUrl;
    }

    canvas.width = width;
    canvas.height = height;

    // Fondo blanco para evitar transparencias accidentales
    context.fillStyle = '#FFFFFF';
    context.fillRect(0, 0, width, height);
    context.drawImage(image, 0, 0, width, height);

    const outputType = isWebpSupported ? 'image/webp' : 'image/jpeg';
    let quality = INITIAL_QUALITY;
    let result = canvas.toDataURL(outputType, quality);
    let estimatedSize = estimateDataUrlSize(result);

    // Ajuste adaptativo: si supera el límite objetivo, bajamos calidad progresivamente
    while (estimatedSize > MAX_TARGET_BYTES && quality > 0.60) {
      quality -= 0.08;
      result = canvas.toDataURL(outputType, quality);
      estimatedSize = estimateDataUrlSize(result);
    }

    return result;
  } catch {
    return originalDataUrl;
  }
}

export function isBlobUrl(url) {
  return typeof url === 'string' && /^blob:/i.test(url.trim());
}

export async function uploadCarImages(files = [], autoId = null) {
  const urls = [];
  for (let index = 0; index < files.length; index += 3) {
    const results = await Promise.allSettled(files.slice(index, index + 3).map(async file => {
      const dataUrl = await compressImageToDataUrl(file);
      return (await api.post('/api/upload', { dataUrl, autoId })).url;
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
    await api.delete('/api/upload', { urls: remoteUrls });
  }
}

