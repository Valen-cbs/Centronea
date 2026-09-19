import { defaultTranscriptionService, WebSpeechTranscriptionStrategy } from '../audio/transcriptionService.js';

export function isSilentTranscript(value) {
  const normalized = String(value || '').trim().toUpperCase();
  return !normalized || normalized === 'SILENCE' || normalized === 'NO_SPEECH';
}

/** Resuelve WebSpeech primero y usa el audio grabado sólo como respaldo. */
export async function resolveUserTranscript({ spokenText, capture,
  transcriber = defaultTranscriptionService, isActive = () => true, onTranscribing }) {
  let text = typeof spokenText === 'string' ? spokenText.trim() : '';
  if (text) {
    if (capture.recorder?.isRecording()) capture.recorder.stop().catch(() => {});
    return text;
  }
  if (!capture.recorder?.isRecording() || !isActive()) return '';
  onTranscribing?.();
  const audio = await capture.recorder.stop();
  if (!isActive() || !audio || audio.size <= 1800) return '';
  text = (await transcriber.transcribe(audio))?.trim() || '';
  return isActive() ? text : '';
}

/** Inicia una escucha completa usando un único MediaStream compartido. */
export async function startLiveCapture({ capture, startMicAnalysis, isActive,
  onTranscript, scheduleFinish, onRecorderError, onRecognitionError }) {
  const stream = await capture.acquire();
  if (!stream || !isActive()) {
    capture.pause();
    return false;
  }
  startMicAnalysis(stream);
  try {
    if (!capture.recorder.isRecording()) await capture.recorder.start(stream);
  } catch (error) {
    onRecorderError?.(error);
  }
  if (!isActive()) {
    capture.recorder.cancel();
    return false;
  }
  if (!WebSpeechTranscriptionStrategy.isSupported()) return true;

  const recognition = new WebSpeechTranscriptionStrategy({ lang: 'es-AR' });
  capture.recognition = recognition;
  recognition.startListening({
    onTranscript: (speech, metadata = {}) => {
      if (!isActive()) return;
      const clean = String(speech || '').trim();
      if (!clean) return;
      onTranscript(clean);
      const punctuation = /[.?!]$/.test(clean);
      scheduleFinish(clean, metadata.isFinal ? (punctuation ? 700 : 800) : 1050);
    },
    onError: onRecognitionError,
  });
  return true;
}
