import {
  getScaledDimensions,
  INITIAL_QUALITY,
  MAX_TARGET_BYTES,
  MIN_QUALITY,
  QUALITY_STEP,
  THUMBNAIL_SIZE,
} from '../lib/imageCompressionPolicy.js';
import type { CompressionReply, CompressionRequest } from '../lib/imageCompressionProtocol.js';

declare const self: DedicatedWorkerGlobalScope;

// Procesar una foto por vez acota la memoria incluso con archivos de cámara 4K.
let queue = Promise.resolve();
self.onmessage = ({ data }: MessageEvent<CompressionRequest>) => {
  queue = queue.then(async () => {
    let bitmap: ImageBitmap | null = null;
    let canvas: OffscreenCanvas | undefined;
    let thumbnail: OffscreenCanvas | undefined;
    try {
      bitmap = await createImageBitmap(data.file);
      const { width, height } = getScaledDimensions(bitmap.width, bitmap.height);
      const alreadyOptimized = width === bitmap.width && height === bitmap.height &&
        data.file.type === data.type && data.file.size <= MAX_TARGET_BYTES;

      canvas = new OffscreenCanvas(width, height);
      const context = canvas.getContext('2d', { alpha: false });
      if (!context) throw new Error('No se pudo procesar la imagen.');

      context.fillStyle = '#fff';
      context.fillRect(0, 0, width, height);
      context.drawImage(bitmap, 0, 0, width, height);
      bitmap.close();
      bitmap = null;
      let quality = INITIAL_QUALITY;
      let image = alreadyOptimized
        ? data.file : await canvas.convertToBlob({ type: data.type, quality });
      while (image.size > MAX_TARGET_BYTES && quality > MIN_QUALITY) {
        quality -= QUALITY_STEP;
        image = await canvas.convertToBlob({ type: data.type, quality });
      }

      const previewSize = getScaledDimensions(width, height, THUMBNAIL_SIZE);
      thumbnail = new OffscreenCanvas(previewSize.width, previewSize.height);
      const previewContext = thumbnail.getContext('2d', { alpha: false });
      if (!previewContext) throw new Error('No se pudo procesar la imagen.');

      previewContext.drawImage(canvas, 0, 0, thumbnail.width, thumbnail.height);
      const preview = await thumbnail.convertToBlob({ type: data.type, quality: INITIAL_QUALITY });
      self.postMessage({ id: data.id, image, thumbnail: preview } satisfies CompressionReply);
    } catch (error) {
      const message = error instanceof Error && error.message
        ? error.message : 'No se pudo procesar la imagen.';
      self.postMessage({ id: data.id, error: message } satisfies CompressionReply);
    } finally {
      bitmap?.close();
      if (canvas) { canvas.width = 0; canvas.height = 0; }
      if (thumbnail) { thumbnail.width = 0; thumbnail.height = 0; }
    }
  });
};
