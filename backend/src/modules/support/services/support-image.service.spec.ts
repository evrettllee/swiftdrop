import {
  BadRequestException,
  PayloadTooLargeException,
  UnsupportedMediaTypeException,
} from '@nestjs/common';
import { Readable } from 'node:stream';
import sharp from 'sharp';
import {
  MEDIA_IMAGE_MAX_BYTES,
  MEDIA_VALIDATION_MESSAGES,
} from '@/integrations/media/constants/media.constants';
import { ImageProcessingService } from '@/integrations/media/services/image-processing.service';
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
import { SUPPORT_ATTACHMENT_MESSAGES } from '../constants/support-attachments.constants';
import { SupportImageService } from './support-image.service';

function makeFile(buffer: Buffer, originalname = 'photo.jpg'): Express.Multer.File {
  return {
    fieldname: 'files',
    originalname,
    encoding: '7bit',
    mimetype: STORAGE_MIME_TYPE.JPEG,
    size: buffer.byteLength,
    buffer,
    stream: Readable.from([]),
    destination: '',
    filename: '',
    path: '',
  };
}

describe('SupportImageService', () => {
  const service = new SupportImageService(new ImageProcessingService());

  it('should preserve dimensions, bake EXIF orientation, and strip metadata without cropping', async () => {
    const jpeg = await createOrientationFixtureJpeg();
    const png = await createSolidPng(24, 16);
    const webp = await createSolidWebp(30, 18);

    const jpegFile = makeFile(jpeg, 'photo.jpg');
    const jpegOut = await service.processOne(jpegFile);
    const pngOut = await service.processOne(makeFile(png, 'screen.png'));
    const webpOut = await service.processOne(makeFile(webp, 'shot.webp'));

    expect(jpegFile.buffer.byteLength).toBe(0);
    expect(jpegOut).toMatchObject({ mimeType: STORAGE_MIME_TYPE.JPEG, width: 8, height: 12 });
    expect(pngOut).toMatchObject({ mimeType: STORAGE_MIME_TYPE.PNG, width: 24, height: 16 });
    expect(webpOut).toMatchObject({ mimeType: STORAGE_MIME_TYPE.WEBP, width: 30, height: 18 });

    const meta = await sharp(jpegOut.buffer).metadata();
    expect([meta.orientation, meta.exif, meta.xmp, meta.iptc].every((v) => v === undefined)).toBe(
      true,
    );
  });

  it('should reject more than 3 files and combined size above 15 MiB before decoding', async () => {
    const valid = await createSolidPng(8, 8);
    expect(() =>
      service.inspectBatch([makeFile(valid), makeFile(valid), makeFile(valid), makeFile(valid)]),
    ).toThrow(new BadRequestException(SUPPORT_ATTACHMENT_MESSAGES.TOO_MANY_FILES));

    const bigFile = Buffer.concat([valid, Buffer.alloc(MEDIA_IMAGE_MAX_BYTES - valid.byteLength)]);
    expect(() =>
      service.inspectBatch([
        makeFile(bigFile),
        makeFile(bigFile),
        makeFile(bigFile),
        makeFile(valid),
      ]),
    ).toThrow(BadRequestException);

    const fiveMb = Buffer.concat([valid, Buffer.alloc(MEDIA_IMAGE_MAX_BYTES - valid.byteLength)]);
    const overFifteenMbFiles = [makeFile(fiveMb), makeFile(fiveMb), makeFile(fiveMb)];
    overFifteenMbFiles[2].buffer = Buffer.concat([fiveMb, Buffer.from([1])]);
    expect(() => service.inspectBatch(overFifteenMbFiles)).toThrow(
      new PayloadTooLargeException(SUPPORT_ATTACHMENT_MESSAGES.COMBINED_TOO_LARGE),
    );
  });

  it('should reject HEIC with an actionable Russian 415 message and reject animated/spoofed images', async () => {
    const heic = Buffer.from([
      0x00, 0x00, 0x00, 0x18, 0x66, 0x74, 0x79, 0x70, 0x68, 0x65, 0x69, 0x63, 0x00, 0x00, 0x00,
      0x00, 0x6d, 0x69, 0x66, 0x31, 0x68, 0x65, 0x69, 0x63,
    ]);

    expect(() => service.inspectBatch([makeFile(heic, 'iphone.heic')])).toThrow(
      new UnsupportedMediaTypeException(MEDIA_VALIDATION_MESSAGES.IMAGE_HEIC_UNSUPPORTED),
    );
    expect(() => service.inspectBatch([makeFile(Buffer.from('GIF89a\x01\x00\x01\x00'))])).toThrow(
      UnsupportedMediaTypeException,
    );
    expect(() => service.inspectBatch([makeFile(Buffer.from('<svg></svg>'))])).toThrow(
      UnsupportedMediaTypeException,
    );
    expect(() => service.inspectBatch([makeFile(Buffer.from('%PDF-1.7\n'))])).toThrow(
      UnsupportedMediaTypeException,
    );

    const apng = await createApngFixture();
    const animatedWebp = await createAnimatedWebpFixture();
    expect(() => service.inspectBatch([makeFile(apng)])).toThrow(UnsupportedMediaTypeException);
    expect(() => service.inspectBatch([makeFile(animatedWebp)])).toThrow(
      UnsupportedMediaTypeException,
    );

    const oversized = createOversizedDimensionPngHeader();
    const oversizedFile = makeFile(oversized);
    await expect(service.processOne(oversizedFile)).rejects.toBeInstanceOf(BadRequestException);
    expect(oversizedFile.buffer.byteLength).toBe(0);
  });
});
