import sharp from 'sharp';
import { STORAGE_MIME_TYPE } from '@/integrations/storage/constants/storage.constants';
import { createOrientationFixtureJpeg } from '@test/support/chat-images';
import {
  MEDIA_ALLOWED_IMAGE_MIME_TYPES,
  MEDIA_IMAGE_MAX_BYTES,
  MEDIA_IMAGE_MAX_HEIGHT,
  MEDIA_IMAGE_MAX_PIXELS,
  MEDIA_IMAGE_MAX_WIDTH,
  MEDIA_IMAGE_MIN_DIMENSION,
  MEDIA_IMAGE_OUTPUT_QUALITY,
  MEDIA_IMAGE_PNG_COMPRESSION_LEVEL,
} from '../constants/media.constants';
import { ImageProcessingService } from './image-processing.service';

const ATTACHMENT_POLICY = {
  maxInputBytes: MEDIA_IMAGE_MAX_BYTES,
  allowedMimeTypes: MEDIA_ALLOWED_IMAGE_MIME_TYPES,
  minDimension: MEDIA_IMAGE_MIN_DIMENSION,
  maxWidth: MEDIA_IMAGE_MAX_WIDTH,
  maxHeight: MEDIA_IMAGE_MAX_HEIGHT,
  maxPixels: MEDIA_IMAGE_MAX_PIXELS,
  quality: MEDIA_IMAGE_OUTPUT_QUALITY,
  pngCompressionLevel: MEDIA_IMAGE_PNG_COMPRESSION_LEVEL,
};

describe('ImageProcessingService metadata stripping', () => {
  const service = new ImageProcessingService();

  it('should strip EXIF GPS, XMP, IPTC, comments and apply orientation on JPEG attachment policy', async () => {
    const rawJpeg = await createOrientationFixtureJpeg();
    const inputMeta = await sharp(rawJpeg).metadata();
    expect(inputMeta.exif).toBeDefined();

    const result = await service.process(rawJpeg, ATTACHMENT_POLICY);
    const metadata = await sharp(result.buffer).metadata();
    const rawText = result.buffer.toString('latin1');

    expect(result).toMatchObject({ mimeType: STORAGE_MIME_TYPE.JPEG, width: 8, height: 12 });
    expect(metadata.format).toBe('jpeg');
    expect(metadata.exif).toBeUndefined();
    expect(metadata.xmp).toBeUndefined();
    expect(metadata.iptc).toBeUndefined();
    expect(metadata.orientation).toBeUndefined();
    expect(rawText).not.toContain('SwiftDropCam');
    expect(rawText).not.toContain('GPS-Secret-XMP');
    expect(rawText).not.toContain('IPTC-Secret');
    expect(rawText).not.toContain('secret-exif-comment');
  });
});
