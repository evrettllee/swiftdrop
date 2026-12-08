import {
  BadRequestException,
  Injectable,
  Optional,
  PayloadTooLargeException,
} from '@nestjs/common';
import { ImageProcessingService } from '@/integrations/media/services/image-processing.service';
import type {
  ImageProcessingPolicy,
  NormalizedImage,
} from '@/integrations/media/types/media.types';
import { inspectIncomingImageBuffer } from '@/integrations/media/utils/image-inspection.util';
import {
  CHAT_ATTACHMENT_MAX_FILES,
  CHAT_ATTACHMENT_MAX_TOTAL_BYTES,
  CHAT_IMAGE_ALLOWED_MIME_TYPES,
  CHAT_IMAGE_MAX_BYTES,
  CHAT_IMAGE_MAX_HEIGHT,
  CHAT_IMAGE_MAX_PIXELS,
  CHAT_IMAGE_MAX_WIDTH,
  CHAT_IMAGE_MIN_DIMENSION,
  CHAT_IMAGE_OUTPUT_QUALITY,
  CHAT_IMAGE_PNG_COMPRESSION_LEVEL,
  CHAT_VALIDATION_MESSAGES,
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

  inspectBatch(files: readonly Express.Multer.File[]): void {
    if (files.length === 0) {
      throw new BadRequestException(CHAT_VALIDATION_MESSAGES.ATTACHMENT_REQUIRED);
    }

    if (files.length > CHAT_ATTACHMENT_MAX_FILES) {
      throw new BadRequestException(CHAT_VALIDATION_MESSAGES.TOO_MANY_FILES);
    }

    let totalInputBytes = 0;

    for (const file of files) {
      totalInputBytes += file.buffer.byteLength;
      if (totalInputBytes > CHAT_ATTACHMENT_MAX_TOTAL_BYTES) {
        throw new PayloadTooLargeException(CHAT_VALIDATION_MESSAGES.COMBINED_TOO_LARGE);
      }

      inspectIncomingImageBuffer(file.buffer, CHAT_IMAGE_POLICY);
    }
  }

  async processOne(file: Express.Multer.File): Promise<NormalizedImage> {
    try {
      const normalized = await this.process(file.buffer);
      if (normalized.sizeBytes > CHAT_IMAGE_MAX_BYTES) {
        throw new PayloadTooLargeException(CHAT_VALIDATION_MESSAGES.OUTPUT_TOO_LARGE);
      }

      return normalized;
    } finally {
      file.buffer = Buffer.alloc(0);
    }
  }
}
