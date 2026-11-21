import { isEmptyTranscript, MAX_DICTATION_PREVIEW_BYTES } from '../../../shared/mediaTransport.js';
import type { TranscriptionService } from './transcriptionService.js';

const FIRST_PREVIEW_MS = 1_400;
const PREVIEW_INTERVAL_MS = 2_700;
const NATIVE_GRACE_MS = 1_600;
const MAX_PREVIEWS = 6;

/** Vista previa acumulada desde el inicio de la grabación, incluidos sus metadatos de audio. */
export function startDictationPreview({ readAudio, service, vocabulary, onText }: {
  readAudio: () => Blob | null;
  service: Pick<TranscriptionService, 'transcribe'>;
  vocabulary?: string;
  onText: (text: string) => void;
}) {
  const controller = new AbortController();
  let lastNative: number | null = null;
  let previousBytes = 0;
  let attempts = 0;
  let timer = setTimeout(check, FIRST_PREVIEW_MS);

  async function check() {
    if (controller.signal.aborted) return;
    const nativeRemaining = lastNative == null ? 0 : NATIVE_GRACE_MS - (Date.now() - lastNative);
    if (nativeRemaining > 0) {
      timer = setTimeout(check, nativeRemaining);
      return;
    }
    const started = Date.now();
    let delay = 500;
    try {
      const nativeAtStart = lastNative;
      const audio = readAudio();
      if (audio && audio.size > MAX_DICTATION_PREVIEW_BYTES) return;
      if (audio && audio.size >= 2000 && audio.size > previousBytes) {
        attempts++;
        previousBytes = audio.size;
        delay = PREVIEW_INTERVAL_MS;
        const text = (await service.transcribe(audio, { context: 'admin', preview: true, signal: controller.signal,
          ...(vocabulary && { vocabulary }),
        })).trim();
        if (!controller.signal.aborted && nativeAtStart === lastNative && !isEmptyTranscript(text)) onText(text);
      }
    } catch {
      // Una vista previa fallida no interrumpe la grabación completa.
    }
    if (!controller.signal.aborted && attempts < MAX_PREVIEWS) timer = setTimeout(check, Math.max(250, delay - (Date.now() - started)));
  }

  return {
    noteNativeText() { lastNative = Date.now(); },
    stop() { controller.abort(); clearTimeout(timer); },
  };
}
