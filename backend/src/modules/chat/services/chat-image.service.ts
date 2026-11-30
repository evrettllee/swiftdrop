import { Injectable, Optional } from '@nestjs/common';
import { ImageProcessingService } from '@/integrations/media/services/image-processing.service';
import type {
  ImageProcessingPolicy,
  NormalizedImage,
} from '@/integrations/media/types/media.types';
import {
  CHAT_IMAGE_ALLOWED_MIME_TYPES,
  CHAT_IMAGE_MAX_BYTES,
  CHAT_IMAGE_MAX_HEIGHT,
  CHAT_IMAGE_MAX_PIXELS,
  CHAT_IMAGE_MAX_WIDTH,
  CHAT_IMAGE_MIN_DIMENSION,
  CHAT_IMAGE_OUTPUT_QUALITY,
  CHAT_IMAGE_PNG_COMPRESSION_LEVEL,
} from '../constants/chat.constants';

const CHAT_IMAGE_POLICY: ImageProcessingPolicy = {
  maxInputBytes: CHAT_IMAGE_MAX_BYTES,
  allowedMimeTypes: CHAT_IMAGE_ALLOWED_MIME_TYPES,
  minDimension: CHAT_IMAGE_MIN_DIMENSION,
  maxWidth: CHAT_IMAGE_MAX_WIDTH,
  maxHeight: CHAT_IMAGE_MAX_HEIGHT,
  maxPixels: CHAT_IMAGE_MAX_PIXELS,
  quality: CHAT_IMAGE_OUTPUT_QUALITY,
  pngCompressionLevel: CHAT_IMAGE_PNG_COMPRESSION_LEVEL,
};

@Injectable()
export class ChatImageService {
  constructor(@Optional() private readonly media?: ImageProcessingService) {}

  process(buffer: Buffer): Promise<NormalizedImage> {
    const processor = this.media ?? new ImageProcessingService();

    return processor.process(buffer, CHAT_IMAGE_POLICY);
  }
}
