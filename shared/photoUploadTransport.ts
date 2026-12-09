import { MAX_MEDIA_JSON_BYTES } from './mediaTransport.ts';

export const MAX_EDITABLE_IMAGE_BYTES = Math.floor((MAX_MEDIA_JSON_BYTES - 100) / 4) * 3;
export const PHOTO_BINARY_CONTENT_TYPE = 'application/octet-stream';
export const PHOTO_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;
export const photoUploadHeaders = {
  mimeType: 'x-photo-mime-type',
  fullLength: 'x-photo-full-length',
  autoId: 'x-photo-auto-id',
  operationId: 'x-photo-operation-id',
  operationIndex: 'x-photo-operation-index',
} as const;

interface PhotoPayload {
  dataUrl: string;
  thumbnailDataUrl?: string;
}

export function fitsPhotoTransport({ dataUrl, thumbnailDataUrl }: PhotoPayload) {
  // Las dos data URLs validadas son ASCII. El margen cubre los otros campos del JSON.
  return dataUrl.length + (thumbnailDataUrl?.length ?? 0) + 100 <= MAX_MEDIA_JSON_BYTES;
}
