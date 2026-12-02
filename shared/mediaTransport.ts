// Margen para el JSON y las cabeceras de la función de Vercel.
export const MAX_MEDIA_JSON_BYTES = 4_400_000;
export const MAX_EDITABLE_IMAGE_BYTES = Math.floor((MAX_MEDIA_JSON_BYTES - 100) / 4) * 3;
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

export interface PhotoPayload {
  dataUrl: string;
  thumbnailDataUrl?: string;
}

export function fitsPhotoTransport({ dataUrl, thumbnailDataUrl }: PhotoPayload) {
  // Las dos data URLs validadas son ASCII. El margen cubre los otros campos del JSON.
  return dataUrl.length + (thumbnailDataUrl?.length ?? 0) + 100 <= MAX_MEDIA_JSON_BYTES;
}
