/** Lee UTF-8 sin perder caracteres divididos entre paquetes y libera el lector. */
export async function* readTextStream(response: Response, signal?: AbortSignal | null): AsyncGenerator<string> {
  if (!response.body) throw new Error('El servidor no devolvió una respuesta de texto.');
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  const cancel = () => { reader.cancel().catch(() => {}); };
  signal?.addEventListener('abort', cancel, { once: true });
  try {
    signal?.throwIfAborted();
    while (true) {
      const { value, done } = await reader.read();
      signal?.throwIfAborted();
      if (done) break;
      const text = decoder.decode(value, { stream: true });
      if (text) yield text;
    }
    const finalText = decoder.decode();
    if (finalText) yield finalText;
  } finally {
    signal?.removeEventListener('abort', cancel);
    await reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}
