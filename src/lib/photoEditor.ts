import { api } from './apiClient.js';
import { readEditableImageSource } from '../services/editableImageCache.js';

export interface PhotoCrop { x: number; y: number; width: number; height: number }
type ImageDimensions = Pick<HTMLImageElement, 'naturalWidth' | 'naturalHeight'>;

export const FULL_CROP: PhotoCrop = { x: 0, y: 0, width: 1, height: 1 };
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

export function fitCrop(aspect: number | null, imageWidth: number, imageHeight: number) {
  if (!aspect) return { ...FULL_CROP };
  const ratio = aspect / (imageWidth / imageHeight);
  const width = Math.min(1, ratio);
  const height = Math.min(1, 1 / ratio);
  return { x: (1 - width) / 2, y: (1 - height) / 2, width, height };
}

export function moveCrop(crop: PhotoCrop, dx: number, dy: number, handle = 'move', ratio: number | null = null) {
  if (handle === 'move') return { ...crop,
    x: clamp(crop.x + dx, 0, 1 - crop.width), y: clamp(crop.y + dy, 0, 1 - crop.height) };
  const west = handle.includes('w');
  const north = handle.includes('n');
  const anchorX = west ? crop.x + crop.width : crop.x;
  const anchorY = north ? crop.y + crop.height : crop.y;
  const maxWidth = west ? anchorX : 1 - anchorX;
  const maxHeight = north ? anchorY : 1 - anchorY;
  let width = clamp(crop.width + (west ? -dx : dx), Math.min(.05, maxWidth), maxWidth);
  let height = clamp(crop.height + (north ? -dy : dy), Math.min(.05, maxHeight), maxHeight);
  if (ratio) {
    width = Math.min(Math.abs(dx) >= Math.abs(dy) ? width : height * ratio, maxWidth, maxHeight * ratio);
    height = width / ratio;
  }
  return { x: west ? anchorX - width : anchorX, y: north ? anchorY - height : anchorY, width, height };
}

export function cropDimensions(image: ImageDimensions, crop: PhotoCrop, requestedWidth = Infinity) {
  const sourceWidth = Math.max(1, Math.round(image.naturalWidth * crop.width));
  const sourceHeight = Math.max(1, Math.round(image.naturalHeight * crop.height));
  const scale = Math.min(1, 1600 / Math.max(sourceWidth, sourceHeight), requestedWidth / sourceWidth);
  return { width: Math.max(1, Math.round(sourceWidth * scale)), height: Math.max(1, Math.round(sourceHeight * scale)) };
}

function decodeImage(src: string, editable = true): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    if (editable) img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('No se pudo abrir la imagen.'));
    img.src = src;
  });
}

// La vista del recorte reutiliza la foto visible, sin esperar CORS ni al servidor.
export const loadPhotoPreview = (src: string) => decodeImage(src, false);

function directEditorSource(src: string) {
  const primary = import.meta.env.VITE_R2_PUBLIC_URL;
  const legacy = import.meta.env.VITE_R2_LEGACY_PUBLIC_URLS as unknown as string[] | undefined;
  if (!primary || !legacy?.length) return src;
  try {
    const url = new URL(src);
    if (url.search || url.hash || url.username || url.password) return src;
    for (const value of legacy) {
      if (!value.trim()) continue;
      const base = new URL(`${value.trim().replace(/\/+$/, '')}/`);
      if (base.origin !== url.origin || !url.pathname.startsWith(`${base.pathname}autos/`)) continue;
      return new URL(url.pathname.slice(base.pathname.length), `${primary.replace(/\/+$/, '')}/`).href;
    }
  } catch { /* Mantener el origen original para imágenes locales y antiguas. */ }
  return src;
}

export async function loadEditableImage(src: string) {
  try { return await decodeImage(directEditorSource(src)); }
  catch (error) {
    if (!/^https?:/.test(src)) throw error;
    const dataUrl = await readEditableImageSource(src, async () => (await api.get<{ dataUrl: string }>('/api/upload', { url: src })).dataUrl);
    return decodeImage(dataUrl);
  }
}

export async function renderPhotoEdit(image: HTMLImageElement, crop: PhotoCrop, dimensions: Pick<PhotoCrop, 'width' | 'height'>) {
  const canvas = document.createElement('canvas');
  canvas.width = dimensions.width;
  canvas.height = dimensions.height;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('No se pudo procesar la imagen.');
  context.fillStyle = '#fff';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(image, Math.round(crop.x * image.naturalWidth), Math.round(crop.y * image.naturalHeight),
    Math.max(1, Math.round(crop.width * image.naturalWidth)), Math.max(1, Math.round(crop.height * image.naturalHeight)),
    0, 0, canvas.width, canvas.height);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/webp', .94));
  if (!blob) throw new Error('No se pudo procesar la imagen.');
  return new File([blob], blob.type === 'image/webp' ? 'foto.webp' : 'foto.png', { type: blob.type });
}
