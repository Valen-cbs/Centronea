export type ImageOutputType = 'image/webp' | 'image/jpeg';

export interface CompressionRequest {
  id: number;
  file: Blob;
  type: ImageOutputType;
}

export interface CompressionResult {
  id: number;
  image: Blob;
  thumbnail: Blob;
}

export type CompressionReply = CompressionResult | { id: number; error: string };
