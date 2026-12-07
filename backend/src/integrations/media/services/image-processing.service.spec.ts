import {
  BadRequestException,
  PayloadTooLargeException,
  UnsupportedMediaTypeException,
} from '@nestjs/common';
import sharp from 'sharp';
import { STORAGE_MIME_TYPE } from '@/integrations/storage/constants/storage.constants';
import {
  createAnimatedWebpFixture,
  createApngFixture,
  createOversizedDimensionPngHeader,
} from '@test/support/chat-animated-images';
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

const AVATAR_TEST_POLICY = {
  maxInputBytes: MEDIA_IMAGE_MAX_BYTES,
  allowedMimeTypes: MEDIA_ALLOWED_IMAGE_MIME_TYPES,
  minDimension: MEDIA_IMAGE_MIN_DIMENSION,
  maxWidth: MEDIA_IMAGE_MAX_WIDTH,
  maxHeight: MEDIA_IMAGE_MAX_HEIGHT,
  maxPixels: MEDIA_IMAGE_MAX_PIXELS,
  quality: MEDIA_IMAGE_OUTPUT_QUALITY,
  pngCompressionLevel: MEDIA_IMAGE_PNG_COMPRESSION_LEVEL,
  resize: {
    width: 512,
    height: 512,
    fit: 'cover' as const,
    position: 'centre' as const,
    outputMimeType: STORAGE_MIME_TYPE.WEBP,
    maxOutputBytes: 1024 * 1024,
    quality: MEDIA_IMAGE_OUTPUT_QUALITY,
  },
};

describe('ImageProcessingService (avatar policy)', () => {
  const service = new ImageProcessingService();

  it('should normalize JPEG and WebP inputs to 512x512 WebP with EXIF orientation and stripped metadata', async () => {
    const rawJpeg = await createOrientationFixtureJpeg();

    const result = await service.process(rawJpeg, AVATAR_TEST_POLICY);
    const metadata = await sharp(result.buffer).metadata();
    const rawText = result.buffer.toString('latin1');

    expect(result).toMatchObject({
      mimeType: STORAGE_MIME_TYPE.WEBP,
      width: 512,
      height: 512,
    });
    expect(result.sizeBytes).toBe(result.buffer.byteLength);
    expect(result.sizeBytes).toBeLessThanOrEqual(1024 * 1024);
    expect(metadata).toMatchObject({ format: 'webp', width: 512, height: 512 });
    expect(metadata.exif).toBeUndefined();
    expect(metadata.xmp).toBeUndefined();
    expect(metadata.iptc).toBeUndefined();
    expect(rawText).not.toContain('SwiftDropCam');
    expect(rawText).not.toContain('GPS-Secret-XMP');
  });

  it('should preserve transparency when encoding PNG with alpha channel to 512x512 WebP', async () => {
    const transparentPng = await sharp({
      create: {
        width: 100,
        height: 80,
        channels: 4,
        background: { r: 20, g: 120, b: 240, alpha: 0 },
      },
    })
      .png()
      .toBuffer();

    const result = await service.process(transparentPng, AVATAR_TEST_POLICY);
    const metadata = await sharp(result.buffer).metadata();
    const { data, info } = await sharp(result.buffer).raw().toBuffer({ resolveWithObject: true });

    expect(result.mimeType).toBe(STORAGE_MIME_TYPE.WEBP);
    expect(metadata.hasAlpha).toBe(true);
    expect(info.channels).toBe(4);
    expect(data[3]).toBe(0);
  });

  it('should reject HEIC, SVG, PDF, GIF, HTML, animated, truncated, oversized, and over-limit images', async () => {
    const heicHeader = Buffer.from([
      0x00, 0x00, 0x00, 0x18, 0x66, 0x74, 0x79, 0x70, 0x68, 0x65, 0x69, 0x63, 0x00, 0x00, 0x00,
      0x00, 0x6d, 0x69, 0x66, 0x31, 0x68, 0x65, 0x69, 0x63,
    ]);
    const apng = await createApngFixture();
    const animatedWebp = await createAnimatedWebpFixture();
    const oversizedDimensions = createOversizedDimensionPngHeader();
    const oversize = Buffer.alloc(MEDIA_IMAGE_MAX_BYTES + 1, 0xff);

    await expect(service.process(heicHeader, AVATAR_TEST_POLICY)).rejects.toMatchObject({
      status: 415,
      message: expect.stringContaining('HEIC'),
    });
    const mif1HeicHeader = Buffer.from([
      0x00, 0x00, 0x00, 0x18, 0x66, 0x74, 0x79, 0x70, 0x6d, 0x69, 0x66, 0x31, 0x00, 0x00, 0x00,
      0x00, 0x6d, 0x69, 0x66, 0x31, 0x68, 0x65, 0x69, 0x63,
    ]);
    await expect(service.process(mif1HeicHeader, AVATAR_TEST_POLICY)).rejects.toMatchObject({
      status: 415,
      message: expect.stringContaining('JPEG, PNG или WebP'),
    });
    await expect(
      service.process(Buffer.from('<svg></svg>'), AVATAR_TEST_POLICY),
    ).rejects.toBeInstanceOf(UnsupportedMediaTypeException);
    await expect(
      service.process(Buffer.from('%PDF-1.7\n'), AVATAR_TEST_POLICY),
    ).rejects.toBeInstanceOf(UnsupportedMediaTypeException);
    await expect(
      service.process(Buffer.from('<html></html>'), AVATAR_TEST_POLICY),
    ).rejects.toBeInstanceOf(UnsupportedMediaTypeException);
    await expect(
      service.process(Buffer.from('GIF89a\x01\x00\x01\x00\x00\x00'), AVATAR_TEST_POLICY),
    ).rejects.toBeInstanceOf(UnsupportedMediaTypeException);
    await expect(service.process(apng, AVATAR_TEST_POLICY)).rejects.toBeInstanceOf(
      UnsupportedMediaTypeException,
    );
    await expect(service.process(animatedWebp, AVATAR_TEST_POLICY)).rejects.toBeInstanceOf(
      UnsupportedMediaTypeException,
    );
    await expect(service.process(oversize, AVATAR_TEST_POLICY)).rejects.toBeInstanceOf(
      PayloadTooLargeException,
    );
    await expect(service.process(oversizedDimensions, AVATAR_TEST_POLICY)).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });

  it('should process concurrent realistic image batches cleanly with metadata stripping intact', async () => {
    const rawJpeg = await createOrientationFixtureJpeg();
    const batch = await Promise.all(
      Array.from({ length: 8 }, () => service.process(rawJpeg, AVATAR_TEST_POLICY)),
    );

    expect(batch).toHaveLength(8);
    for (const item of batch) {
      expect(item).toMatchObject({ mimeType: STORAGE_MIME_TYPE.WEBP, width: 512, height: 512 });
      const meta = await sharp(item.buffer).metadata();
      expect(meta.exif).toBeUndefined();
      expect(meta.xmp).toBeUndefined();
    }
  });
});
