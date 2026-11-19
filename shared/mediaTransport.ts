// Margen para el JSON y las cabeceras de la función de Vercel.
export const MAX_MEDIA_JSON_BYTES = 4_400_000;
export const MAX_EDITABLE_IMAGE_BYTES = Math.floor((MAX_MEDIA_JSON_BYTES - 100) / 4) * 3;

export interface PhotoPayload {
  dataUrl: string;
  thumbnailDataUrl?: string;
}

export function fitsPhotoTransport({ dataUrl, thumbnailDataUrl }: PhotoPayload) {
  // Las dos data URLs validadas son ASCII. El margen cubre los otros campos del JSON.
  return dataUrl.length + (thumbnailDataUrl?.length ?? 0) + 100 <= MAX_MEDIA_JSON_BYTES;
}
