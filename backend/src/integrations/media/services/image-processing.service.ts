import { Injectable } from '@nestjs/common';
import type { ImageProcessingPolicy, NormalizedImage } from '../types/media.types';
import { normalizeImageBuffer } from '../utils/image-processor.util';

@Injectable()
export class ImageProcessingService {
  process(buffer: Buffer, policy: ImageProcessingPolicy): Promise<NormalizedImage> {
    return normalizeImageBuffer(buffer, policy);
  }
}
