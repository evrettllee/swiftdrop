import {
  BadRequestException,
  PayloadTooLargeException,
  UnsupportedMediaTypeException,
} from '@nestjs/common';
import sharp, { type Metadata } from 'sharp';
import { STORAGE_MIME_TYPE } from '@/integrations/storage/constants/storage.constants';
import type { StorageMimeType } from '@/integrations/storage/types/storage.types';
import {
  CHAT_IMAGE_MAX_BYTES,
  CHAT_IMAGE_MAX_HEIGHT,
  CHAT_IMAGE_MAX_PIXELS,
  CHAT_IMAGE_MAX_WIDTH,
  CHAT_IMAGE_MIN_DIMENSION,
  CHAT_IMAGE_OUTPUT_QUALITY,
  CHAT_IMAGE_PNG_COMPRESSION_LEVEL,
  CHAT_VALIDATION_MESSAGES,
} from '../constants/chat.constants';
import { inspectIncomingImageBuffer } from './chat-image-inspection.util';

export type NormalizedChatImage = {
  buffer: Buffer;
  mimeType: StorageMimeType;
  sizeBytes: number;
  width: number;
  height: number;
};

const EXPECTED_SHARP_FORMAT: Record<StorageMimeType, string> = {
  [STORAGE_MIME_TYPE.JPEG]: 'jpeg',
  [STORAGE_MIME_TYPE.PNG]: 'png',
  [STORAGE_MIME_TYPE.WEBP]: 'webp',
};

const PIXEL_LIMIT_ERROR_PATTERN = /pixel limit/i;

function assertValidDimensions(
  width: number | undefined,
  height: number | undefined,
): {
  width: number;
  height: number;
} {
  if (
    width === undefined ||
    height === undefined ||
    !Number.isInteger(width) ||
    !Number.isInteger(height) ||
    width < CHAT_IMAGE_MIN_DIMENSION ||
    height < CHAT_IMAGE_MIN_DIMENSION ||
    width > CHAT_IMAGE_MAX_WIDTH ||
    height > CHAT_IMAGE_MAX_HEIGHT ||
    width * height > CHAT_IMAGE_MAX_PIXELS
  ) {
    throw new BadRequestException(CHAT_VALIDATION_MESSAGES.ATTACHMENT_DIMENSIONS_INVALID);
  }

  return { width, height };
}

function validateSharpMetadata(metadata: Metadata, expectedMimeType: StorageMimeType): void {
  if (metadata.format !== EXPECTED_SHARP_FORMAT[expectedMimeType]) {
    throw new UnsupportedMediaTypeException(CHAT_VALIDATION_MESSAGES.ATTACHMENT_UNSUPPORTED_FORMAT);
  }

  if (metadata.pages !== undefined && metadata.pages > 1) {
    throw new UnsupportedMediaTypeException(
      CHAT_VALIDATION_MESSAGES.ATTACHMENT_ANIMATED_UNSUPPORTED,
    );
  }

  assertValidDimensions(metadata.width, metadata.height);
}

function encodeNormalizedPipeline(buffer: Buffer, mimeType: StorageMimeType): sharp.Sharp {
  const pipeline = sharp(buffer, {
    limitInputPixels: CHAT_IMAGE_MAX_PIXELS,
    animated: false,
    failOn: 'error',
  }).rotate();

  if (mimeType === STORAGE_MIME_TYPE.JPEG) {
    return pipeline.jpeg({ quality: CHAT_IMAGE_OUTPUT_QUALITY });
  }

  if (mimeType === STORAGE_MIME_TYPE.PNG) {
    return pipeline.png({ compressionLevel: CHAT_IMAGE_PNG_COMPRESSION_LEVEL });
  }

  return pipeline.webp({ quality: CHAT_IMAGE_OUTPUT_QUALITY });
}

function mapSharpFailure(error: unknown): Error {
  const message = error instanceof Error ? error.message : '';

  if (PIXEL_LIMIT_ERROR_PATTERN.test(message)) {
    return new BadRequestException(CHAT_VALIDATION_MESSAGES.ATTACHMENT_DIMENSIONS_INVALID);
  }

  return new BadRequestException(CHAT_VALIDATION_MESSAGES.ATTACHMENT_INVALID_IMAGE);
}

export async function normalizeChatImage(inputBuffer: Buffer): Promise<NormalizedChatImage> {
  const expectedMimeType = inspectIncomingImageBuffer(inputBuffer);

  let metadata: Metadata;
  try {
    metadata = await sharp(inputBuffer, {
      limitInputPixels: CHAT_IMAGE_MAX_PIXELS,
      animated: false,
      failOn: 'error',
    }).metadata();
  } catch (error) {
    throw mapSharpFailure(error);
  }

  validateSharpMetadata(metadata, expectedMimeType);

  let encoded: { data: Buffer; info: sharp.OutputInfo };
  try {
    encoded = await encodeNormalizedPipeline(inputBuffer, expectedMimeType).toBuffer({
      resolveWithObject: true,
    });
  } catch (error) {
    throw mapSharpFailure(error);
  }

  const dimensions = assertValidDimensions(encoded.info.width, encoded.info.height);

  if (encoded.data.byteLength === 0) {
    throw new BadRequestException(CHAT_VALIDATION_MESSAGES.ATTACHMENT_INVALID_IMAGE);
  }

  if (encoded.data.byteLength > CHAT_IMAGE_MAX_BYTES) {
    throw new PayloadTooLargeException(CHAT_VALIDATION_MESSAGES.ATTACHMENT_TOO_LARGE);
  }

  return {
    buffer: encoded.data,
    mimeType: expectedMimeType,
    sizeBytes: encoded.data.byteLength,
    width: dimensions.width,
    height: dimensions.height,
  };
}
