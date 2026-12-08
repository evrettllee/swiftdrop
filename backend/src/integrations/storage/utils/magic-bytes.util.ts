import {
  STORAGE_ERROR_CODE,
  STORAGE_MAGIC_HEADER_BYTES,
  STORAGE_MESSAGES,
  STORAGE_MIME_TYPE,
} from '../constants/storage.constants';
import { StorageValidationError } from '../errors/storage.error';
import type { StorageMimeType } from '../types/storage.types';

const JPEG_HEADER = [0xff, 0xd8, 0xff] as const;
const PNG_HEADER = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a] as const;
const RIFF_HEADER = [0x52, 0x49, 0x46, 0x46] as const;
const WEBP_MARKER = [0x57, 0x45, 0x42, 0x50] as const;
const WEBP_MARKER_OFFSET = 8;

function matchesBytes(buffer: Uint8Array, offset: number, signature: readonly number[]): boolean {
  if (buffer.byteLength < offset + signature.length) {
    return false;
  }

  for (let index = 0; index < signature.length; index += 1) {
    if (buffer[offset + index] !== signature[index]) {
      return false;
    }
  }

  return true;
}

export function detectMagicMimeType(header: Uint8Array): StorageMimeType | null {
  if (matchesBytes(header, 0, JPEG_HEADER)) {
    return STORAGE_MIME_TYPE.JPEG;
  }

  if (matchesBytes(header, 0, PNG_HEADER)) {
    return STORAGE_MIME_TYPE.PNG;
  }

  if (
    header.byteLength >= STORAGE_MAGIC_HEADER_BYTES &&
    matchesBytes(header, 0, RIFF_HEADER) &&
    matchesBytes(header, WEBP_MARKER_OFFSET, WEBP_MARKER)
  ) {
    return STORAGE_MIME_TYPE.WEBP;
  }

  return null;
}

export function assertAllowedMagicMimeType(
  header: Uint8Array,
  allowedMimeTypes: readonly StorageMimeType[],
): StorageMimeType {
  if (header.byteLength === 0) {
    throw new StorageValidationError(STORAGE_ERROR_CODE.EMPTY_FILE, STORAGE_MESSAGES.EMPTY_FILE);
  }

  const detected = detectMagicMimeType(header);

  if (detected === null || !allowedMimeTypes.includes(detected)) {
    throw new StorageValidationError(
      STORAGE_ERROR_CODE.UNSUPPORTED_FILE_TYPE,
      STORAGE_MESSAGES.UNSUPPORTED_FILE_TYPE,
    );
  }

  return detected;
}
