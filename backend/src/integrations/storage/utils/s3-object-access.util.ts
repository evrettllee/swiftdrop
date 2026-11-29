import { DeleteObjectCommand, type S3Client } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { GetObjectCommand } from '@aws-sdk/client-s3';
import type { Logger } from '@nestjs/common';
import {
  STORAGE_ERROR_CODE,
  STORAGE_LOG_MESSAGES,
  STORAGE_MESSAGES,
  STORAGE_SIGNED_URL_MAX_TTL_SECONDS,
  STORAGE_SIGNED_URL_MIN_TTL_SECONDS,
} from '../constants/storage.constants';
import { StorageOperationError, StorageValidationError } from '../errors/storage.error';
import type { SignedDownloadUrlResult, StorageConfig } from '../types/storage.types';
import { assertValidObjectKey, sanitizeUrlForLog } from './object-key.util';
import { extractS3ErrorCode, isS3NotFoundError, mapS3Error } from './s3-error.util';

export async function getS3SignedDownloadUrl(
  client: S3Client,
  config: StorageConfig,
  logger: Logger,
  key: string,
  ttlSeconds?: number,
): Promise<SignedDownloadUrlResult> {
  const safeKey = assertValidObjectKey(key);
  const expiresInSeconds = ttlSeconds ?? config.signedUrlTtlSeconds;

  if (
    !Number.isInteger(expiresInSeconds) ||
    expiresInSeconds < STORAGE_SIGNED_URL_MIN_TTL_SECONDS ||
    expiresInSeconds > STORAGE_SIGNED_URL_MAX_TTL_SECONDS
  ) {
    throw new StorageValidationError(
      STORAGE_ERROR_CODE.SIGNED_URL_TTL_INVALID,
      STORAGE_MESSAGES.SIGNED_URL_TTL_INVALID,
    );
  }

  try {
    const command = new GetObjectCommand({ Bucket: config.bucket, Key: safeKey });
    const url = await getSignedUrl(client, command, { expiresIn: expiresInSeconds });

    return { url, expiresInSeconds };
  } catch (error) {
    logger.error(
      `${STORAGE_LOG_MESSAGES.OPERATION_FAILED}: getSignedDownloadUrl (${sanitizeUrlForLog(config.endpoint)})`,
    );
    throw new StorageOperationError(
      STORAGE_ERROR_CODE.UNAVAILABLE,
      STORAGE_MESSAGES.UNAVAILABLE,
      error,
    );
  }
}

export async function deleteS3Object(
  client: S3Client,
  config: StorageConfig,
  logger: Logger,
  key: string,
): Promise<void> {
  const safeKey = assertValidObjectKey(key);

  try {
    await client.send(new DeleteObjectCommand({ Bucket: config.bucket, Key: safeKey }), {
      abortSignal: AbortSignal.timeout(config.timeoutMs),
    });
  } catch (error) {
    if (isS3NotFoundError(error)) {
      return;
    }

    logger.error(
      `${STORAGE_LOG_MESSAGES.OPERATION_FAILED}: deleteObject, code ${extractS3ErrorCode(error)}`,
    );
    throw mapS3Error(error, STORAGE_ERROR_CODE.DELETE_FAILED, STORAGE_MESSAGES.DELETE_FAILED);
  }
}
