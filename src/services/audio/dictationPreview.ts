import { isEmptyTranscript, MAX_DICTATION_PREVIEW_BYTES } from '../../../shared/mediaTransport.js';
import type { TranscriptionService } from './transcriptionService.js';

const PREVIEW_INTERVAL_MS = 3_000;
const MAX_PREVIEWS = 4;

/** Vista previa acumulada desde el inicio de la grabación, incluidos sus metadatos de audio. */
export function startDictationPreview({ readAudio, service, onText }: {
  readAudio: () => Blob | null;
  service: Pick<TranscriptionService, 'transcribe'>;
  onText: (text: string) => void;
}) {
  const controller = new AbortController();
  let lastNative = Date.now();
  let previousBytes = 0;
  let attempts = 0;
  let timer = setTimeout(check, PREVIEW_INTERVAL_MS);

  async function check() {
    if (controller.signal.aborted) return;
    try {
      const nativeAtStart = lastNative;
      if (Date.now() - nativeAtStart >= PREVIEW_INTERVAL_MS) {
        const audio = readAudio();
        if (audio && audio.size > MAX_DICTATION_PREVIEW_BYTES) return;
        if (audio && audio.size >= 2000 && audio.size > previousBytes) {
          attempts++;
          previousBytes = audio.size;
          const text = (await service.transcribe(audio, { context: 'admin', preview: true, signal: controller.signal })).trim();
          if (!controller.signal.aborted && nativeAtStart === lastNative && !isEmptyTranscript(text)) onText(text);
        }
      }
    } catch {
      // Una vista previa fallida no interrumpe la grabación completa.
    }
    if (!controller.signal.aborted && attempts < MAX_PREVIEWS) timer = setTimeout(check, PREVIEW_INTERVAL_MS);
  }

  return {
    noteNativeText() { lastNative = Date.now(); },
    stop() { controller.abort(); clearTimeout(timer); },
  };
}
