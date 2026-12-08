import {
  BadRequestException,
  Injectable,
  Optional,
  PayloadTooLargeException,
} from '@nestjs/common';
import { ImageProcessingService } from '@/integrations/media/services/image-processing.service';
import type { NormalizedImage } from '@/integrations/media/types/media.types';
import { inspectIncomingImageBuffer } from '@/integrations/media/utils/image-inspection.util';
import {
  SUPPORT_ATTACHMENT_MAX_FILES,
  SUPPORT_ATTACHMENT_MAX_TOTAL_BYTES,
  SUPPORT_ATTACHMENT_MESSAGES,
  SUPPORT_IMAGE_POLICY,
} from '../constants/support-attachments.constants';

@Injectable()
export class SupportImageService {
  constructor(@Optional() private readonly media?: ImageProcessingService) {}

  inspectBatch(files: readonly Express.Multer.File[]): void {
    if (files.length > SUPPORT_ATTACHMENT_MAX_FILES) {
      throw new BadRequestException(SUPPORT_ATTACHMENT_MESSAGES.TOO_MANY_FILES);
    }

    let totalInputBytes = 0;

    for (const file of files) {
      totalInputBytes += file.buffer.byteLength;
      if (totalInputBytes > SUPPORT_ATTACHMENT_MAX_TOTAL_BYTES) {
        throw new PayloadTooLargeException(SUPPORT_ATTACHMENT_MESSAGES.COMBINED_TOO_LARGE);
      }

      inspectIncomingImageBuffer(file.buffer, SUPPORT_IMAGE_POLICY);
    }
  }

  async processOne(file: Express.Multer.File): Promise<NormalizedImage> {
    const processor = this.media ?? new ImageProcessingService();

    try {
      return await processor.process(file.buffer, SUPPORT_IMAGE_POLICY);
    } finally {
      file.buffer = Buffer.alloc(0);
    }
  }
}
