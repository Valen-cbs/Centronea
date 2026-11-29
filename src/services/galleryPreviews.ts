import { catalogPhotoUrl, photoDisplayUrl } from '../lib/photoDisplayUrl.js';

const CONCURRENT_PREVIEWS = 4;
const PREVIEW_DEADLINE_MS = 2200;

interface PreviewTarget {
  image: HTMLImageElement;
  url: string;
}

let prepared: { key: string; images: HTMLImageElement[] } | undefined;
let warmup: { key: string; controller: AbortController } | undefined;

function loadPreview({ image, url }: PreviewTarget, signal: AbortSignal, decode: boolean) {
  return new Promise<boolean>(resolve => {
    if (signal.aborted) { resolve(false); return; }
    let settled = false;
    function finish(loaded: boolean) {
      if (settled) return;
      settled = true;
      signal.removeEventListener('abort', cancel);
      image.onload = image.onerror = null;
      resolve(loaded);
    }
    function cancel() {
      image.removeAttribute('src');
      finish(false);
    }
    const onLoad = async () => {
      if (settled || image.onload !== onLoad) return;
      image.onload = null;
      if (decode) {
        try { await image.decode(); } catch { /* onload ya confirmó el recurso. */ }
      }
      finish(!signal.aborted && image.naturalWidth > 0);
    };
    image.onload = onLoad;
    image.onerror = () => finish(false);
    signal.addEventListener('abort', cancel, { once: true });
    image.src = url;
    if (image.complete && image.naturalWidth > 0) void onLoad();
  });
}

async function loadBatch(count: number, signal: AbortSignal, load: (index: number, signal: AbortSignal) => Promise<boolean>) {
  const loaded = Array<boolean>(count).fill(false);
  let index = 0;
  async function next() {
    while (!signal.aborted && index < count) {
      const position = index++;
      const task = new AbortController();
      const cancel = () => task.abort();
      signal.addEventListener('abort', cancel, { once: true });
      const deadline = setTimeout(cancel, PREVIEW_DEADLINE_MS);
      try {
        loaded[position] = await load(position, task.signal);
      } finally {
        clearTimeout(deadline);
        signal.removeEventListener('abort', cancel);
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(count, CONCURRENT_PREVIEWS) }, next));
  return loaded;
}

/** Aprovecha la caché HTTP del navegador y libera cada imagen al completar la precarga. */
export async function warmGalleryPreviews(photos: readonly string[]) {
  if (photos.length < 2) return;
  const urls = photos.map(catalogPhotoUrl);
  if (photos.some((photo, index) => urls[index] === photoDisplayUrl(photo))) return;
  const key = JSON.stringify(urls);
  if (warmup?.key === key || prepared?.key === key) return;
  warmup?.controller.abort();
  prepared = undefined;
  const candidate = { key, controller: new AbortController() };
  const images: HTMLImageElement[] = [];
  warmup = candidate;
  try {
    // Crear las imágenes por demanda evita retener todo el lote fuera del visor.
    const results = await loadBatch(Math.min(urls.length, 20), candidate.controller.signal, (index, signal) => {
      const image = new Image();
      image.fetchPriority = 'low';
      images[index] = image;
      return loadPreview({ image, url: urls[index] }, signal, true);
    });
    if (!candidate.controller.signal.aborted && results.length === urls.length && results.every(Boolean)) prepared = { key, images };
  } finally {
    if (warmup === candidate) warmup = undefined;
  }
}

export function hasPreparedGalleryPreviews(photos: readonly string[]) {
  return prepared?.key === JSON.stringify(photos.map(catalogPhotoUrl)) &&
    prepared.images.every(image => image.complete && image.naturalWidth > 0);
}

export function prepareGalleryPreviews(targets: readonly PreviewTarget[], signal: AbortSignal, onSettled?: (index: number, loaded: boolean) => void) {
  if (warmup && warmup.key !== JSON.stringify(targets.map(target => target.url))) warmup.controller.abort();
  return loadBatch(targets.length, signal, async (index, batchSignal) => {
    const loaded = await loadPreview(targets[index], batchSignal, true);
    if (!signal.aborted) onSettled?.(index, loaded);
    return loaded;
  });
}

export async function retryGalleryPreview(target: PreviewTarget, signal: AbortSignal) {
  const [loaded] = await loadBatch(1, signal, (_index, batchSignal) => loadPreview(target, batchSignal, true));
  return loaded;
}
