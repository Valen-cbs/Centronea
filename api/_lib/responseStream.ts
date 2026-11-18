import { once } from 'node:events';
import type { ServerResponse } from 'node:http';

/** La conexión HTTP posee su cancelación y libera sus listeners al finalizar. */
export function createResponseStream(res: ServerResponse, timeoutMs: number) {
  const controller = new AbortController();
  const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(timeoutMs)]);
  const onClose = () => { if (!res.writableEnded) controller.abort(); };
  res.on('close', onClose);

  return {
    signal,
    get disconnected() { return controller.signal.aborted; },
    async write(chunk: string | Uint8Array) {
      signal.throwIfAborted();
      if (!res.write(chunk)) await once(res, 'drain', { signal });
    },
    abort() { controller.abort(); },
    dispose() {
      controller.abort();
      res.off('close', onClose);
    },
  };
}
