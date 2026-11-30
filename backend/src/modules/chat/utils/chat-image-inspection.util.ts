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
import {
  CHAT_IMAGE_ALLOWED_MIME_TYPES,
  CHAT_IMAGE_MAX_BYTES,
  CHAT_VALIDATION_MESSAGES,
} from '../constants/chat.constants';

const PNG_SIGNATURE_BYTES = 8;
const PNG_CHUNK_HEADER_BYTES = 8;
const PNG_CRC_BYTES = 4;
const PNG_ANIMATED_CHUNKS = ['acTL', 'fcTL', 'fdAT'] as const;

const RIFF_HEADER_BYTES = 12;
const RIFF_CHUNK_HEADER_BYTES = 8;
const WEBP_ANIMATION_CHUNK_NAMES = ['ANIM', 'ANMF'] as const;
const WEBP_EXTENDED_CHUNK = 'VP8X';
const WEBP_ANIMATION_FLAG = 0x02;

function assertNotAnimatedPng(buffer: Buffer): void {
  let offset = PNG_SIGNATURE_BYTES;

  while (offset + PNG_CHUNK_HEADER_BYTES <= buffer.byteLength) {
    const chunkLength = buffer.readUInt32BE(offset);
    const chunkType = buffer.subarray(offset + 4, offset + 8).toString('ascii');

    if ((PNG_ANIMATED_CHUNKS as readonly string[]).includes(chunkType)) {
      throw new UnsupportedMediaTypeException(
        CHAT_VALIDATION_MESSAGES.ATTACHMENT_ANIMATED_UNSUPPORTED,
      );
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
      throw new UnsupportedMediaTypeException(
        CHAT_VALIDATION_MESSAGES.ATTACHMENT_ANIMATED_UNSUPPORTED,
      );
    }

    if (chunkType === WEBP_EXTENDED_CHUNK && dataStart < buffer.byteLength) {
      if ((buffer[dataStart] & WEBP_ANIMATION_FLAG) !== 0) {
        throw new UnsupportedMediaTypeException(
          CHAT_VALIDATION_MESSAGES.ATTACHMENT_ANIMATED_UNSUPPORTED,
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

export function inspectIncomingImageBuffer(buffer: Buffer): StorageMimeType {
  if (buffer.byteLength === 0) {
    throw new BadRequestException(CHAT_VALIDATION_MESSAGES.ATTACHMENT_EMPTY);
  }

  if (buffer.byteLength > CHAT_IMAGE_MAX_BYTES) {
    throw new PayloadTooLargeException(CHAT_VALIDATION_MESSAGES.ATTACHMENT_TOO_LARGE);
  }

  let mimeType: StorageMimeType;

  try {
    mimeType = assertAllowedMagicMimeType(buffer, CHAT_IMAGE_ALLOWED_MIME_TYPES);
  } catch (error) {
    if (error instanceof StorageValidationError && error.code === STORAGE_ERROR_CODE.EMPTY_FILE) {
      throw new BadRequestException(CHAT_VALIDATION_MESSAGES.ATTACHMENT_EMPTY);
    }

    throw new UnsupportedMediaTypeException(CHAT_VALIDATION_MESSAGES.ATTACHMENT_UNSUPPORTED_FORMAT);
  }

  if (mimeType === STORAGE_MIME_TYPE.PNG) {
    assertNotAnimatedPng(buffer);
  } else if (mimeType === STORAGE_MIME_TYPE.WEBP) {
    assertNotAnimatedWebp(buffer);
  }

  return mimeType;
}
