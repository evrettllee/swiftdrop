import type { StorageMimeType } from '@/integrations/storage/types/storage.types';

export type ImageResizePolicy = {
  width: number;
  height: number;
  fit: 'cover';
  position: 'centre';
  outputMimeType: StorageMimeType;
  maxOutputBytes: number;
  quality?: number;
};

export type ImageProcessingPolicy = {
  maxInputBytes: number;
  allowedMimeTypes: readonly StorageMimeType[];
  minDimension: number;
  maxWidth: number;
  maxHeight: number;
  maxPixels: number;
  quality: number;
  pngCompressionLevel: number;
  resize?: ImageResizePolicy;
};

export type NormalizedImage = {
  buffer: Buffer;
  mimeType: StorageMimeType;
  sizeBytes: number;
  width: number;
  height: number;
};
