import { randomUUID } from 'node:crypto';
import {
  STORAGE_DISALLOWED_KEY_SUBSTRINGS,
  STORAGE_ERROR_CODE,
  STORAGE_KEY_PATTERN,
  STORAGE_KEY_PREFIX_PATTERN,
  STORAGE_MAX_KEY_LENGTH,
  STORAGE_MESSAGES,
  STORAGE_MIME_EXTENSION,
} from '../constants/storage.constants';
import { StorageValidationError } from '../errors/storage.error';
import type { StorageMimeType } from '../types/storage.types';

const DATE_PAD_LENGTH = 2;
const DATE_PAD_CHAR = '0';
const MONTH_OFFSET = 1;
const QUERY_STRING_SEPARATOR = '?';
const SEGMENT_SEPARATOR = '/';

export function assertValidKeyPrefix(prefix: string): string {
  if (
    !STORAGE_KEY_PREFIX_PATTERN.test(prefix) ||
    STORAGE_DISALLOWED_KEY_SUBSTRINGS.some((forbidden) => prefix.includes(forbidden))
  ) {
    throw new StorageValidationError(
      STORAGE_ERROR_CODE.INVALID_POLICY,
      STORAGE_MESSAGES.INVALID_POLICY,
    );
  }

  return prefix;
}

export function generateOpaqueObjectKey(
  prefix: string,
  mimeType: StorageMimeType,
  now: Date = new Date(),
): string {
  const safePrefix = assertValidKeyPrefix(prefix);
  const year = String(now.getUTCFullYear());
  const month = String(now.getUTCMonth() + MONTH_OFFSET).padStart(DATE_PAD_LENGTH, DATE_PAD_CHAR);
  const extension = STORAGE_MIME_EXTENSION[mimeType];

  return [safePrefix, year, month, `${randomUUID()}.${extension}`].join(SEGMENT_SEPARATOR);
}

export function assertValidObjectKey(key: string): string {
  if (
    typeof key !== 'string' ||
    key.length === 0 ||
    key.length > STORAGE_MAX_KEY_LENGTH ||
    !STORAGE_KEY_PATTERN.test(key) ||
    STORAGE_DISALLOWED_KEY_SUBSTRINGS.some((forbidden) => key.includes(forbidden))
  ) {
    throw new StorageValidationError(STORAGE_ERROR_CODE.INVALID_KEY, STORAGE_MESSAGES.INVALID_KEY);
  }

  return key;
}

export function sanitizeUrlForLog(rawUrl: string): string {
  const queryIndex = rawUrl.indexOf(QUERY_STRING_SEPARATOR);

  return queryIndex === -1 ? rawUrl : rawUrl.slice(0, queryIndex);
}
