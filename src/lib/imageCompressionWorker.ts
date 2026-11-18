import type {
  CompressionReply,
  CompressionRequest,
  CompressionResult,
  ImageOutputType,
} from './imageCompressionProtocol.js';

interface PendingCompression {
  resolve: (value: CompressionResult | null) => void;
  reject: (error: unknown) => void;
}

let worker: Worker | null = null;
let unavailable = false;
let nextId = 0;
const requests = new Map<number, PendingCompression>();

/** Un solo worker, creado al subir fotos. Sin red ni tareas periódicas. */
export function compressImageInWorker(file: Blob, type: ImageOutputType): Promise<CompressionResult | null> {
  if (unavailable || !(file instanceof Blob) || typeof Worker !== 'function' ||
      typeof OffscreenCanvas !== 'function' || typeof createImageBitmap !== 'function') return Promise.resolve(null);
  if (!worker) {
    try {
      worker = new Worker(new URL('../workers/imageCompression.worker.ts', import.meta.url), { type: 'module' });
      worker.onmessage = ({ data }: MessageEvent<CompressionReply>) => {
        const pending = requests.get(data.id);
        requests.delete(data.id);
        if ('error' in data) pending?.reject(new Error(data.error));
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
  const activeWorker = worker;
  return new Promise((resolve, reject) => {
    const id = ++nextId;
    requests.set(id, { resolve, reject });
    const request: CompressionRequest = { id, file, type };
    try {
      activeWorker.postMessage(request);
    } catch (error) {
      requests.delete(id);
      reject(error);
    }
  });
}
