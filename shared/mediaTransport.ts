// Margen para el JSON y las cabeceras de la función de Vercel.
export const MAX_MEDIA_JSON_BYTES = 4_400_000;
export const MAX_AUDIO_BYTES = 3 * 1024 * 1024;
export const AUDIO_BINARY_CONTENT_TYPE = 'application/octet-stream';
export const AUDIO_VOCABULARY_LIMIT = 120;
export const transcriptionHeaders = {
  mimeType: 'x-transcription-mime-type',
  provider: 'x-transcription-provider',
  context: 'x-transcription-context',
  vocabulary: 'x-transcription-vocabulary',
} as const;

export function isEmptyTranscript(text: string) {
  const words = text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  return /^(?:silence|no speech|(?:muchas )?gracias por (?:ver|mirar)(?: (?:el |este )?video)?|subtitulos(?: realizados)? por .+)?$/.test(words);
}
