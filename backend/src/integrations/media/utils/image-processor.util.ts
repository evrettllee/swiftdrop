import {
  BadRequestException,
  PayloadTooLargeException,
  UnsupportedMediaTypeException,
} from '@nestjs/common';
import sharp, { type Metadata } from 'sharp';
import { STORAGE_MIME_TYPE } from '@/integrations/storage/constants/storage.constants';
import type { StorageMimeType } from '@/integrations/storage/types/storage.types';
import { MEDIA_VALIDATION_MESSAGES } from '../constants/media.constants';
import type { ImageProcessingPolicy, NormalizedImage } from '../types/media.types';
import { inspectIncomingImageBuffer } from './image-inspection.util';

const EXPECTED_SHARP_FORMAT: Record<StorageMimeType, string> = {
  [STORAGE_MIME_TYPE.JPEG]: 'jpeg',
  [STORAGE_MIME_TYPE.PNG]: 'png',
  [STORAGE_MIME_TYPE.WEBP]: 'webp',
};

const PIXEL_LIMIT_ERROR_PATTERN = /pixel limit/i;

function assertValidDimensions(
  width: number | undefined,
  height: number | undefined,
  policy: ImageProcessingPolicy,
): { width: number; height: number } {
  if (
    width === undefined ||
    height === undefined ||
    !Number.isInteger(width) ||
    !Number.isInteger(height) ||
    width < policy.minDimension ||
    height < policy.minDimension ||
    width > policy.maxWidth ||
    height > policy.maxHeight ||
    width * height > policy.maxPixels
  ) {
    throw new BadRequestException(MEDIA_VALIDATION_MESSAGES.IMAGE_DIMENSIONS_INVALID);
  }

  return { width, height };
}

function validateMetadata(
  metadata: Metadata,
  expectedMimeType: StorageMimeType,
  policy: ImageProcessingPolicy,
): void {
  if (metadata.format !== EXPECTED_SHARP_FORMAT[expectedMimeType]) {
    throw new UnsupportedMediaTypeException(MEDIA_VALIDATION_MESSAGES.IMAGE_UNSUPPORTED_FORMAT);
  }

  if (metadata.pages !== undefined && metadata.pages > 1) {
    throw new UnsupportedMediaTypeException(MEDIA_VALIDATION_MESSAGES.IMAGE_ANIMATED_UNSUPPORTED);
  }

  assertValidDimensions(metadata.width, metadata.height, policy);
}

function buildSharpPipeline(
  buffer: Buffer,
  inputMimeType: StorageMimeType,
  policy: ImageProcessingPolicy,
): { pipeline: sharp.Sharp; outputMimeType: StorageMimeType } {
  let pipeline = sharp(buffer, {
    limitInputPixels: policy.maxPixels,
    animated: false,
    failOn: 'error',
  }).rotate();

  if (policy.resize) {
    pipeline = pipeline.resize(policy.resize.width, policy.resize.height, {
      fit: policy.resize.fit,
      position: policy.resize.position,
    });
  }

  const outputMimeType = policy.resize?.outputMimeType ?? inputMimeType;
  const quality = policy.resize?.quality ?? policy.quality;

  if (outputMimeType === STORAGE_MIME_TYPE.JPEG) {
    return { pipeline: pipeline.jpeg({ quality }), outputMimeType };
  }

  if (outputMimeType === STORAGE_MIME_TYPE.PNG) {
    return {
      pipeline: pipeline.png({ compressionLevel: policy.pngCompressionLevel }),
      outputMimeType,
    };
  }

  return { pipeline: pipeline.webp({ quality }), outputMimeType };
}

function mapSharpFailure(error: unknown): Error {
  const message = error instanceof Error ? error.message : '';

  return PIXEL_LIMIT_ERROR_PATTERN.test(message)
    ? new BadRequestException(MEDIA_VALIDATION_MESSAGES.IMAGE_DIMENSIONS_INVALID)
    : new BadRequestException(MEDIA_VALIDATION_MESSAGES.IMAGE_INVALID);
}

export async function normalizeImageBuffer(
  inputBuffer: Buffer,
  policy: ImageProcessingPolicy,
): Promise<NormalizedImage> {
  const inputMimeType = inspectIncomingImageBuffer(inputBuffer, policy);

  let metadata: Metadata;
  try {
    metadata = await sharp(inputBuffer, {
      limitInputPixels: policy.maxPixels,
      animated: false,
      failOn: 'error',
    }).metadata();
  } catch (error) {
    throw mapSharpFailure(error);
  }

  validateMetadata(metadata, inputMimeType, policy);

  const { pipeline, outputMimeType } = buildSharpPipeline(inputBuffer, inputMimeType, policy);
  let encoded: { data: Buffer; info: sharp.OutputInfo };
  try {
    encoded = await pipeline.toBuffer({ resolveWithObject: true });
  } catch (error) {
    throw mapSharpFailure(error);
  }

  const dimensions = assertValidDimensions(encoded.info.width, encoded.info.height, policy);
  if (
    policy.resize &&
    (dimensions.width !== policy.resize.width || dimensions.height !== policy.resize.height)
  ) {
    throw new BadRequestException(MEDIA_VALIDATION_MESSAGES.IMAGE_INVALID);
  }

  const maxOutputBytes = policy.resize?.maxOutputBytes ?? policy.maxInputBytes;
  if (encoded.data.byteLength === 0) {
    throw new BadRequestException(MEDIA_VALIDATION_MESSAGES.IMAGE_INVALID);
  }
  if (encoded.data.byteLength > maxOutputBytes) {
    throw new PayloadTooLargeException(MEDIA_VALIDATION_MESSAGES.IMAGE_TOO_LARGE);
  }

  return {
    buffer: encoded.data,
    mimeType: outputMimeType,
    sizeBytes: encoded.data.byteLength,
    width: dimensions.width,
    height: dimensions.height,
  };
}
