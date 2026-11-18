// Procesar una foto por vez acota la memoria incluso con archivos de cámara 4K.
let queue = Promise.resolve();
self.onmessage = ({ data }) => {
  queue = queue.then(async () => {
    let bitmap;
    let canvas;
    let thumbnail;
    try {
      bitmap = await createImageBitmap(data.file);
      const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
      const width = Math.max(1, Math.round(bitmap.width * scale));
      const height = Math.max(1, Math.round(bitmap.height * scale));
      canvas = new OffscreenCanvas(width, height);
      const context = canvas.getContext('2d', { alpha: false });
      context.fillStyle = '#fff';
      context.fillRect(0, 0, width, height);
      context.drawImage(bitmap, 0, 0, width, height);
      bitmap.close();
      bitmap = null;
      let quality = .82;
      let image = scale === 1 && data.file.type === data.type && data.file.size <= 700 * 1024
        ? data.file : await canvas.convertToBlob({ type: data.type, quality });
      while (image.size > 700 * 1024 && quality > .60) {
        quality -= .08;
        image = await canvas.convertToBlob({ type: data.type, quality });
      }
      const thumbnailScale = Math.min(1, 640 / Math.max(width, height));
      thumbnail = new OffscreenCanvas(Math.max(1, Math.round(width * thumbnailScale)), Math.max(1, Math.round(height * thumbnailScale)));
      thumbnail.getContext('2d', { alpha: false }).drawImage(canvas, 0, 0, thumbnail.width, thumbnail.height);
      const preview = await thumbnail.convertToBlob({ type: data.type, quality: .82 });
      self.postMessage({ id: data.id, image, thumbnail: preview });
    } catch (error) {
      self.postMessage({ id: data.id, error: error.message || 'No se pudo procesar la imagen.' });
    } finally {
      bitmap?.close();
      if (canvas) { canvas.width = 0; canvas.height = 0; }
      if (thumbnail) { thumbnail.width = 0; thumbnail.height = 0; }
    }
  });
};
