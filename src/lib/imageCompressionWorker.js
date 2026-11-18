let worker = null;
let unavailable = false;
let nextId = 0;
const requests = new Map();

/** Un solo worker, creado al subir fotos. Sin red ni tareas periódicas. */
export function compressImageInWorker(file, type) {
  if (unavailable || !(file instanceof Blob) || typeof Worker !== 'function' ||
      typeof OffscreenCanvas !== 'function' || typeof createImageBitmap !== 'function') return Promise.resolve(null);
  if (!worker) {
    try {
      worker = new Worker(new URL('../workers/imageCompression.worker.js', import.meta.url), { type: 'module' });
      worker.onmessage = ({ data }) => {
        const pending = requests.get(data.id);
        requests.delete(data.id);
        if (data.error) pending?.reject(new Error(data.error));
        else pending?.resolve(data);
      };
      worker.onerror = () => {
        unavailable = true;
        worker?.terminate();
        worker = null;
        for (const pending of requests.values()) pending.resolve(null);
        requests.clear();
      };
    } catch { unavailable = true; return Promise.resolve(null); }
  }
  return new Promise((resolve, reject) => {
    const id = ++nextId;
    requests.set(id, { resolve, reject });
    try { worker.postMessage({ id, file, type }); }
    catch (error) { requests.delete(id); reject(error); }
  });
}
