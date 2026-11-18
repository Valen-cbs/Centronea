import { MsEdgeTTS, OUTPUT_FORMAT } from 'msedge-tts';
import { withAbort } from '../_lib/abort.ts';
import type { Readable } from 'node:stream';
import type { TtsCommand } from '../_schemas/mediaSchemas.ts';

// El adaptador libera el websocket tanto al terminar como al desconectarse el cliente.
export async function* synthesizeSpeech({ text, voice, rate, signal }: TtsCommand & { signal: AbortSignal }): AsyncGenerator<Uint8Array> {
  const tts = new MsEdgeTTS();
  const edgeSignal = AbortSignal.any([signal, AbortSignal.timeout(12000)]);
  let audioStream: Readable | undefined;
  let emitted = false;
  const abort = () => { audioStream?.destroy(edgeSignal.reason); tts.close(); };
  edgeSignal.addEventListener('abort', abort, { once: true });
  try {
    edgeSignal.throwIfAborted();
    await withAbort(tts.setMetadata(voice, OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3), edgeSignal);
    // toStream admite SSML; los datos deben tratarse como texto.
    const escaped = text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    ({ audioStream } = tts.toStream(escaped, { rate }));
    for await (const chunk of audioStream) {
      edgeSignal.throwIfAborted();
      emitted = true;
      yield chunk;
    }
    if (emitted) return;
  } catch (error) {
    signal.throwIfAborted();
    if (emitted) throw error;
  } finally {
    edgeSignal.removeEventListener('abort', abort);
    audioStream?.destroy();
    tts.close();
  }
  // Google limita cada segmento; preservar todo el texto en vez de truncarlo.
  for (const segment of text.match(/.{1,180}(?:\s|$)|.{1,180}/gs) || []) {
    signal.throwIfAborted();
    const params = new URLSearchParams({ ie: 'UTF-8', q: segment, tl: 'es', client: 'tw-ob' });
    const response = await fetch(`https://translate.google.com/translate_tts?${params}`, { signal });
    if (!response.ok) throw new Error('El proveedor de voz no está disponible.');
    yield Buffer.from(await response.arrayBuffer());
  }
}
