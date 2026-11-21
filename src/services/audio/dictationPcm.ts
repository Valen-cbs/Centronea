import processorUrl from './dictationPcm.worklet.js?url&no-inline';

export function encodeDictationWave(blocks: Int16Array[], sampleRate: number) {
  const sampleCount = blocks.reduce((size, block) => size + block.length, 0);
  const buffer = new ArrayBuffer(44 + 2 * sampleCount);
  const view = new DataView(buffer);
  const tag = (offset: number, value: string) => {
    for (let index = 0; index < value.length; index++) view.setUint8(offset + index, value.charCodeAt(index));
  };
  tag(0, 'RIFF');
  view.setUint32(4, buffer.byteLength - 8, true);
  tag(8, 'WAVE');
  tag(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  tag(36, 'data');
  view.setUint32(40, buffer.byteLength - 44, true);
  let offset = 44;
  for (const block of blocks) for (const sample of block) {
    view.setInt16(offset, sample, true);
    offset += 2;
  }
  return new Blob([buffer], { type: 'audio/wav' });
}

/** Captura sólo los primeros 20 s para vistas previas WAV legibles antes de detener el micrófono. */
export function captureDictationPreview(stream: MediaStream) {
  const Context = window.AudioContext || window.webkitAudioContext;
  if (!Context || typeof AudioWorkletNode === 'undefined') return null;
  const context = new Context();
  if (!context.audioWorklet) {
    void context.close().catch(() => {});
    return null;
  }
  const sampleRate = Math.min(16000, context.sampleRate);
  const blocks: Int16Array[] = [];
  let count = 0;
  let node: AudioWorkletNode | undefined;
  let source: MediaStreamAudioSourceNode | undefined;
  let closed = false;
  const close = () => {
    if (closed) return;
    closed = true;
    if (node) node.port.onmessage = null;
    node?.disconnect();
    source?.disconnect();
    void context.close().catch(() => {});
  };
  void context.audioWorklet.addModule(processorUrl).then(() => {
    if (closed) return;
    source = context.createMediaStreamSource(stream);
    node = new AudioWorkletNode(context, 'dictation-pcm');
    node.port.onmessage = ({ data }: MessageEvent<Int16Array>) => {
      blocks.push(data);
      count += data.length;
      if (count >= sampleRate * 20) close();
    };
    // El procesador no escribe salida. Se conecta para mantener activo el grafo de captura.
    source.connect(node).connect(context.destination);
    return context.resume();
  }).catch((error: unknown) => {
    console.warn('[Dictado] No se pudo iniciar la vista previa WAV:', error instanceof Error ? error.name : 'AudioWorklet');
    close();
  });
  return {
    read: () => blocks.length ? encodeDictationWave(blocks, sampleRate) : null,
    close,
  };
}
