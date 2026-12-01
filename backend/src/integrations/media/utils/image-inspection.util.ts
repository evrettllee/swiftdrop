import {
  BadRequestException,
  PayloadTooLargeException,
  UnsupportedMediaTypeException,
} from '@nestjs/common';
import {
  STORAGE_ERROR_CODE,
  STORAGE_MIME_TYPE,
} from '@/integrations/storage/constants/storage.constants';
import { StorageValidationError } from '@/integrations/storage/errors/storage.error';
import type { StorageMimeType } from '@/integrations/storage/types/storage.types';
import { assertAllowedMagicMimeType } from '@/integrations/storage/utils/magic-bytes.util';
import { MEDIA_VALIDATION_MESSAGES } from '../constants/media.constants';

const PNG_SIGNATURE_BYTES = 8;
const PNG_CHUNK_HEADER_BYTES = 8;
const PNG_CRC_BYTES = 4;
const PNG_ANIMATED_CHUNKS = ['acTL', 'fcTL', 'fdAT'] as const;

const RIFF_HEADER_BYTES = 12;
const RIFF_CHUNK_HEADER_BYTES = 8;
const WEBP_ANIMATION_CHUNK_NAMES = ['ANIM', 'ANMF'] as const;
const WEBP_EXTENDED_CHUNK = 'VP8X';
const WEBP_ANIMATION_FLAG = 0x02;

const ISOBMFF_MIN_HEADER_BYTES = 12;
const ISOBMFF_FTYP_OFFSET = 4;
const ISOBMFF_FTYP_TAG = 'ftyp';
const ISOBMFF_MAJOR_BRAND_OFFSET = 8;
const ISOBMFF_COMPAT_BRANDS_OFFSET = 16;
const ISOBMFF_BRAND_BYTES = 4;
const ISOBMFF_MAX_SCAN_BYTES = 64;
const HEIC_BRANDS = new Set(['heic', 'heix', 'hevc', 'hevx']);
const HEIF_CONTAINER_BRANDS = new Set(['mif1', 'msf1']);

function isHeicBuffer(buffer: Buffer): boolean {
  if (buffer.byteLength < ISOBMFF_MIN_HEADER_BYTES) {
    return false;
  }

  const boxType = buffer
    .subarray(ISOBMFF_FTYP_OFFSET, ISOBMFF_FTYP_OFFSET + ISOBMFF_BRAND_BYTES)
    .toString('ascii');
  if (boxType !== ISOBMFF_FTYP_TAG) {
    return false;
  }

  const majorBrand = buffer
    .subarray(ISOBMFF_MAJOR_BRAND_OFFSET, ISOBMFF_MAJOR_BRAND_OFFSET + ISOBMFF_BRAND_BYTES)
    .toString('ascii');
  if (HEIC_BRANDS.has(majorBrand)) {
    return true;
  }

  if (!HEIF_CONTAINER_BRANDS.has(majorBrand)) {
    return false;
  }

  const boxSize = buffer.readUInt32BE(0);
  const scanEnd = Math.min(boxSize, buffer.byteLength, ISOBMFF_MAX_SCAN_BYTES);

  for (
    let offset = ISOBMFF_COMPAT_BRANDS_OFFSET;
    offset + ISOBMFF_BRAND_BYTES <= scanEnd;
    offset += ISOBMFF_BRAND_BYTES
  ) {
    const compatBrand = buffer.subarray(offset, offset + ISOBMFF_BRAND_BYTES).toString('ascii');
    if (HEIC_BRANDS.has(compatBrand)) {
      return true;
    }
  }

  return false;
}

function assertNotAnimatedPng(buffer: Buffer): void {
  let offset = PNG_SIGNATURE_BYTES;

  while (offset + PNG_CHUNK_HEADER_BYTES <= buffer.byteLength) {
    const chunkLength = buffer.readUInt32BE(offset);
    const chunkType = buffer.subarray(offset + 4, offset + 8).toString('ascii');

    if ((PNG_ANIMATED_CHUNKS as readonly string[]).includes(chunkType)) {
      throw new UnsupportedMediaTypeException(MEDIA_VALIDATION_MESSAGES.IMAGE_ANIMATED_UNSUPPORTED);
    }

    const nextOffset = offset + PNG_CHUNK_HEADER_BYTES + chunkLength + PNG_CRC_BYTES;
    if (nextOffset <= offset || nextOffset > buffer.byteLength) {
      break;
    }

    offset = nextOffset;
  }
}

function assertNotAnimatedWebp(buffer: Buffer): void {
  let offset = RIFF_HEADER_BYTES;

  while (offset + RIFF_CHUNK_HEADER_BYTES <= buffer.byteLength) {
    const chunkType = buffer.subarray(offset, offset + 4).toString('ascii');
    const chunkSize = buffer.readUInt32LE(offset + 4);
    const dataStart = offset + RIFF_CHUNK_HEADER_BYTES;

    if ((WEBP_ANIMATION_CHUNK_NAMES as readonly string[]).includes(chunkType)) {
      throw new UnsupportedMediaTypeException(MEDIA_VALIDATION_MESSAGES.IMAGE_ANIMATED_UNSUPPORTED);
    }

    if (chunkType === WEBP_EXTENDED_CHUNK && dataStart < buffer.byteLength) {
      if ((buffer[dataStart] & WEBP_ANIMATION_FLAG) !== 0) {
        throw new UnsupportedMediaTypeException(
          MEDIA_VALIDATION_MESSAGES.IMAGE_ANIMATED_UNSUPPORTED,
        );
      }
    }

    const paddedSize = chunkSize + (chunkSize % 2);
    const nextOffset = dataStart + paddedSize;
    if (nextOffset <= offset) {
      break;
    }

    offset = nextOffset;
  }
}

export function inspectIncomingImageBuffer(
  buffer: Buffer,
  options: { maxInputBytes: number; allowedMimeTypes: readonly StorageMimeType[] },
): StorageMimeType {
  if (buffer.byteLength === 0) {
    throw new BadRequestException(MEDIA_VALIDATION_MESSAGES.IMAGE_EMPTY);
  }

  if (buffer.byteLength > options.maxInputBytes) {
    throw new PayloadTooLargeException(MEDIA_VALIDATION_MESSAGES.IMAGE_TOO_LARGE);
  }

  let mimeType: StorageMimeType;

  try {
    mimeType = assertAllowedMagicMimeType(buffer, options.allowedMimeTypes);
  } catch (error) {
    if (error instanceof StorageValidationError && error.code === STORAGE_ERROR_CODE.EMPTY_FILE) {
      throw new BadRequestException(MEDIA_VALIDATION_MESSAGES.IMAGE_EMPTY);
    }

    if (isHeicBuffer(buffer)) {
      throw new UnsupportedMediaTypeException(MEDIA_VALIDATION_MESSAGES.IMAGE_HEIC_UNSUPPORTED);
    }

    throw new UnsupportedMediaTypeException(MEDIA_VALIDATION_MESSAGES.IMAGE_UNSUPPORTED_FORMAT);
  }

  if (mimeType === STORAGE_MIME_TYPE.PNG) {
    assertNotAnimatedPng(buffer);
  } else if (mimeType === STORAGE_MIME_TYPE.WEBP) {
    assertNotAnimatedWebp(buffer);
  }

  return mimeType;
}
