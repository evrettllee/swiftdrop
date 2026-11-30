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
import {
  createOrientationFixtureJpeg,
  createSolidPng,
  createSolidWebp,
} from '@test/support/chat-images';
import { CHAT_IMAGE_CONCURRENCY_LIMIT, CHAT_IMAGE_MAX_BYTES } from '../constants/chat.constants';
import { ChatImageService } from './chat-image.service';

describe('ChatImageService', () => {
  const service = new ChatImageService();

  it('should normalize valid JPEG, PNG, and WebP images', async () => {
    const png = await createSolidPng(16, 12);
    const webp = await createSolidWebp(20, 10);

    const pngResult = await service.process(png);
    const webpResult = await service.process(webp);

    expect(pngResult).toMatchObject({
      mimeType: STORAGE_MIME_TYPE.PNG,
      width: 16,
      height: 12,
    });
    expect(pngResult.sizeBytes).toBe(pngResult.buffer.byteLength);
    expect(webpResult).toMatchObject({
      mimeType: STORAGE_MIME_TYPE.WEBP,
      width: 20,
      height: 10,
    });
  });

  it('should bake EXIF orientation and strip EXIF, GPS, XMP, IPTC, and comments', async () => {
    const rawWithMetadata = await createOrientationFixtureJpeg();
    const inputMeta = await sharp(rawWithMetadata).metadata();
    expect(inputMeta.orientation).toBe(6);
    expect(inputMeta.exif).toBeDefined();
    expect(inputMeta.xmp).toBeDefined();

    const result = await service.process(rawWithMetadata);
    const outputMeta = await sharp(result.buffer).metadata();
    const outputText = result.buffer.toString('latin1');

    expect(result.mimeType).toBe(STORAGE_MIME_TYPE.JPEG);
    expect(result.width).toBe(8);
    expect(result.height).toBe(12);
    expect(outputMeta.orientation).toBeUndefined();
    expect(outputMeta.exif).toBeUndefined();
    expect(outputMeta.xmp).toBeUndefined();
    expect(outputMeta.iptc).toBeUndefined();
    expect(outputText).not.toContain('SwiftDropCam');
    expect(outputText).not.toContain('secret-exif-comment');
    expect(outputText).not.toContain('GPS-Secret-XMP');
    expect(outputText).not.toContain('IPTC-Secret');

    const { data, info } = await sharp(result.buffer).raw().toBuffer({ resolveWithObject: true });
    expect(info).toMatchObject({ width: 8, height: 12, channels: 3 });
    const topLeftR = data[0];
    const bottomLeftB = data[(info.height - 1) * info.width * 3 + 2];
    expect(topLeftR).toBeGreaterThan(200);
    expect(bottomLeftB).toBeGreaterThan(200);
  });

  it('should reject APNG and animated WebP files', async () => {
    const apng = await createApngFixture();
    const animatedWebp = await createAnimatedWebpFixture();

    await expect(service.process(apng)).rejects.toBeInstanceOf(UnsupportedMediaTypeException);
    await expect(service.process(animatedWebp)).rejects.toBeInstanceOf(
      UnsupportedMediaTypeException,
    );
  });

  it('should reject empty, oversized, spoofed, truncated, and oversized-dimension images', async () => {
    const oversize = Buffer.concat([
      await createSolidPng(4, 4),
      Buffer.alloc(CHAT_IMAGE_MAX_BYTES),
    ]);
    const validJpeg = await createOrientationFixtureJpeg();
    const truncatedJpeg = validJpeg.subarray(0, 40);
    const oversizedDimensions = createOversizedDimensionPngHeader();

    await expect(service.process(Buffer.alloc(0))).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.process(oversize)).rejects.toBeInstanceOf(PayloadTooLargeException);
    await expect(service.process(Buffer.from('<svg></svg>'))).rejects.toBeInstanceOf(
      UnsupportedMediaTypeException,
    );
    await expect(
      service.process(Buffer.from('GIF89a\x01\x00\x01\x00\x00\x00')),
    ).rejects.toBeInstanceOf(UnsupportedMediaTypeException);
    await expect(service.process(truncatedJpeg)).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.process(oversizedDimensions)).rejects.toBeInstanceOf(BadRequestException);
  });

  it('should bound concurrent image processing to configured concurrency limit', async () => {
    const png = await createSolidPng(32, 32);
    let maxObserved = 0;
    const tasks = Array.from({ length: CHAT_IMAGE_CONCURRENCY_LIMIT + 3 }, async () => {
      const promise = service.process(png);
      maxObserved = Math.max(maxObserved, service.getActiveCount());
      return promise;
    });

    const results = await Promise.all(tasks);
    expect(results).toHaveLength(CHAT_IMAGE_CONCURRENCY_LIMIT + 3);
    expect(maxObserved).toBeLessThanOrEqual(CHAT_IMAGE_CONCURRENCY_LIMIT);
    expect(service.getActiveCount()).toBe(0);
    expect(service.getQueuedCount()).toBe(0);
  });

  it('should transfer freed slots without exceeding concurrency limit when new callers arrive during release', async () => {
    const png = await createSolidPng(16, 16);
    const localService = new ChatImageService();
    const firstWave = Array.from({ length: CHAT_IMAGE_CONCURRENCY_LIMIT + 1 }, () =>
      localService.process(png),
    );
    expect(localService.getActiveCount()).toBe(CHAT_IMAGE_CONCURRENCY_LIMIT);
    expect(localService.getQueuedCount()).toBe(1);

    await Promise.race(firstWave);
    expect(localService.getActiveCount()).toBeLessThanOrEqual(CHAT_IMAGE_CONCURRENCY_LIMIT);
    const intruder = localService.process(png);
    expect(localService.getActiveCount()).toBeLessThanOrEqual(CHAT_IMAGE_CONCURRENCY_LIMIT);

    await Promise.all([...firstWave, intruder]);
    expect(localService.getActiveCount()).toBe(0);
  });
});
