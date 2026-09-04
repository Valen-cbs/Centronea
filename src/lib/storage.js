export const DEFAULT_CAR_IMAGE_URL =
  'https://images.unsplash.com/photo-1503376780353-7e6692767b70?auto=format&fit=crop&w=1200&q=80';

const MAX_IMAGE_SIZE = 1600;
const JPEG_QUALITY = 0.82;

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

async function compressImageToDataUrl(file) {
  const originalDataUrl = await readFileAsDataUrl(file);

  if (typeof document === 'undefined') {
    return originalDataUrl;
  }

  try {
    const image = await loadImage(originalDataUrl);
    const { width, height } = getScaledDimensions(image.naturalWidth, image.naturalHeight);
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d');

    if (!context) {
      return originalDataUrl;
    }

    canvas.width = width;
    canvas.height = height;
    context.drawImage(image, 0, 0, width, height);

    return canvas.toDataURL('image/jpeg', JPEG_QUALITY);
  } catch {
    return originalDataUrl;
  }
}

export function isBlobUrl(url) {
  return typeof url === 'string' && /^blob:/i.test(url.trim());
}

function getAdminToken() {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.sessionStorage.getItem('centronea_admin_session');
    if (!raw) return null;
    return JSON.parse(raw)?.token ?? null;
  } catch {
    return null;
  }
}

export async function uploadCarImages(files = []) {
  const token = getAdminToken();

  return Promise.all(
    files.map(async (file) => {
      const dataUrl = await compressImageToDataUrl(file);

      const res = await fetch('/api/upload', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ dataUrl }),
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || 'Error al subir la imagen a Cloudflare R2');
      }

      const data = await res.json();
      return data.url;
    })
  );
}

export async function removeCarImages(urls = []) {
  urls.forEach((url) => {
    if (isBlobUrl(url) && typeof URL !== 'undefined' && URL.revokeObjectURL) {
      URL.revokeObjectURL(url);
    }
  });
}
