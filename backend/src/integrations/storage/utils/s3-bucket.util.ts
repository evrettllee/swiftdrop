import { CreateBucketCommand, HeadBucketCommand, type S3Client } from '@aws-sdk/client-s3';
import type { Logger } from '@nestjs/common';
import {
  STORAGE_ERROR_CODE,
  STORAGE_LOG_MESSAGES,
  STORAGE_MESSAGES,
} from '../constants/storage.constants';
import { StorageUnavailableError } from '../errors/storage.error';
import type { StorageConfig } from '../types/storage.types';
import { verifyBucketAclPrivate, verifyBucketPolicyPrivate } from './s3-bucket-privacy.util';
import { isS3BucketAlreadyExistsError, isS3NotFoundError } from './s3-error.util';

async function createPrivateBucket(
  client: S3Client,
  config: StorageConfig,
  logger: Logger,
): Promise<void> {
  try {
    await client.send(new CreateBucketCommand({ Bucket: config.bucket }), {
      abortSignal: AbortSignal.timeout(config.timeoutMs),
    });
    logger.log(`${STORAGE_LOG_MESSAGES.INIT_CREATED}: ${config.bucket}`);
  } catch (error) {
    if (!isS3BucketAlreadyExistsError(error)) {
      throw error;
    }
  }
}

export async function ensurePrivateBucket(
  client: S3Client,
  config: StorageConfig,
  logger: Logger,
): Promise<void> {
  try {
    await client.send(new HeadBucketCommand({ Bucket: config.bucket }), {
      abortSignal: AbortSignal.timeout(config.timeoutMs),
    });
  } catch (error) {
    if (!isS3NotFoundError(error) || config.isProduction) {
      throw new StorageUnavailableError(
        STORAGE_ERROR_CODE.BUCKET_INIT_FAILED,
        STORAGE_MESSAGES.BUCKET_INIT_FAILED,
        error,
      );
    }

    await createPrivateBucket(client, config, logger);
  }

  await verifyBucketPolicyPrivate(client, config, logger);
  await verifyBucketAclPrivate(client, config, logger);
  logger.log(`${STORAGE_LOG_MESSAGES.INIT_READY}: ${config.bucket}`);
}

export async function checkS3BucketHealth(
  client: S3Client,
  config: StorageConfig,
  timeoutMs: number,
): Promise<boolean> {
  try {
    await client.send(new HeadBucketCommand({ Bucket: config.bucket }), {
      abortSignal: AbortSignal.timeout(timeoutMs),
    });
    return true;
  } catch {
    return false;
  }
}
