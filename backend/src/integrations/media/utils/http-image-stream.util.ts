import { StreamableFile } from '@nestjs/common';
import type { Response } from 'express';
import type { Readable } from 'node:stream';
import { MEDIA_RESPONSE_HEADERS } from '../constants/media.constants';

export type PrivateImageStream = {
  stream: Readable;
  contentType: string;
  sizeBytes: number;
  filename: string;
};

export function streamPrivateImageResponse(
  res: Response,
  image: PrivateImageStream,
  cacheControl: string,
): StreamableFile {
  res.setHeader(MEDIA_RESPONSE_HEADERS.CONTENT_TYPE, image.contentType);
  if (image.sizeBytes > 0) {
    res.setHeader(MEDIA_RESPONSE_HEADERS.CONTENT_LENGTH, String(image.sizeBytes));
  }
  res.setHeader(MEDIA_RESPONSE_HEADERS.X_CONTENT_TYPE_OPTIONS, MEDIA_RESPONSE_HEADERS.NOSNIFF);
  res.setHeader(MEDIA_RESPONSE_HEADERS.CACHE_CONTROL, cacheControl);
  res.setHeader(MEDIA_RESPONSE_HEADERS.CONTENT_DISPOSITION, `inline; filename="${image.filename}"`);
  res.on('close', () => {
    if (!image.stream.destroyed) {
      image.stream.destroy();
    }
  });

  return new StreamableFile(image.stream);
}
