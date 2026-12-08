import {
  STORAGE_BUCKET_EXISTS_ERROR_NAMES,
  STORAGE_ERROR_CODE,
  STORAGE_MESSAGES,
  STORAGE_NOT_FOUND_ERROR_NAMES,
  STORAGE_NOT_FOUND_STATUS_CODE,
  STORAGE_NO_POLICY_ERROR_NAMES,
  STORAGE_UNSUPPORTED_ERROR_NAMES,
} from '../constants/storage.constants';
import {
  StorageError,
  StorageObjectNotFoundError,
  StorageOperationError,
  StorageUnavailableError,
} from '../errors/storage.error';

const TIMEOUT_ERROR_CODES = [
  'ETIMEDOUT',
  'ECONNRESET',
  'ECONNREFUSED',
  'EHOSTUNREACH',
  'ENOTFOUND',
];
const TIMEOUT_ERROR_NAMES = ['TimeoutError', 'AbortError'];
const UNKNOWN_CODE = 'UNKNOWN';

type ErrorMetadataCarrier = {
  name?: unknown;
  code?: unknown;
  Code?: unknown;
  $metadata?: { httpStatusCode?: unknown };
};

function asErrorCarrier(error: unknown): ErrorMetadataCarrier | null {
  if (typeof error !== 'object' || error === null) {
    return null;
  }

  return error;
}

export function extractS3ErrorName(error: unknown): string {
  const carrier = asErrorCarrier(error);
  const name = carrier?.name;

  return typeof name === 'string' && name.length > 0 ? name : UNKNOWN_CODE;
}

export function extractS3HttpStatus(error: unknown): number | undefined {
  const carrier = asErrorCarrier(error);
  const status = carrier?.$metadata?.httpStatusCode;

  return typeof status === 'number' ? status : undefined;
}

export function extractS3ErrorCode(error: unknown): string {
  const carrier = asErrorCarrier(error);
  const candidates = [carrier?.Code, carrier?.code, carrier?.name];

  for (const candidate of candidates) {
    if (typeof candidate === 'string' && candidate.length > 0) {
      return candidate;
    }
  }

  return UNKNOWN_CODE;
}

export function isS3NotFoundError(error: unknown): boolean {
  const names: readonly string[] = STORAGE_NOT_FOUND_ERROR_NAMES;

  return (
    extractS3HttpStatus(error) === STORAGE_NOT_FOUND_STATUS_CODE ||
    names.includes(extractS3ErrorName(error)) ||
    names.includes(extractS3ErrorCode(error))
  );
}

export function isS3BucketAlreadyExistsError(error: unknown): boolean {
  const names: readonly string[] = STORAGE_BUCKET_EXISTS_ERROR_NAMES;

  return names.includes(extractS3ErrorName(error)) || names.includes(extractS3ErrorCode(error));
}

export function isS3NoPolicyError(error: unknown): boolean {
  const names: readonly string[] = STORAGE_NO_POLICY_ERROR_NAMES;

  return (
    isS3NotFoundError(error) ||
    names.includes(extractS3ErrorName(error)) ||
    names.includes(extractS3ErrorCode(error))
  );
}

export function isS3UnsupportedError(error: unknown): boolean {
  const names: readonly string[] = STORAGE_UNSUPPORTED_ERROR_NAMES;

  return names.includes(extractS3ErrorName(error)) || names.includes(extractS3ErrorCode(error));
}

export function isS3ConnectivityError(error: unknown): boolean {
  const code = extractS3ErrorCode(error);
  const name = extractS3ErrorName(error);

  return TIMEOUT_ERROR_CODES.includes(code) || TIMEOUT_ERROR_NAMES.includes(name);
}

export function mapS3Error(
  error: unknown,
  fallbackCode: string,
  fallbackMessage: string,
): StorageError {
  if (error instanceof StorageError) {
    return error;
  }

  if (isS3NotFoundError(error)) {
    return new StorageObjectNotFoundError(
      STORAGE_ERROR_CODE.OBJECT_NOT_FOUND,
      STORAGE_MESSAGES.OBJECT_NOT_FOUND,
      error,
    );
  }

  if (isS3ConnectivityError(error)) {
    return new StorageUnavailableError(
      STORAGE_ERROR_CODE.UNAVAILABLE,
      STORAGE_MESSAGES.UNAVAILABLE,
      error,
    );
  }

  return new StorageOperationError(fallbackCode, fallbackMessage, error);
}
