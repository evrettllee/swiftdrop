import type { S3Client } from '@aws-sdk/client-s3';
import { Logger, type OnApplicationShutdown, type OnModuleInit } from '@nestjs/common';
import {
  STORAGE_DEFAULT_CONTENT_DISPOSITION,
  STORAGE_ERROR_CODE,
  STORAGE_LOG_MESSAGES,
  STORAGE_MESSAGES,
} from '../constants/storage.constants';
import { StorageGateway } from '../contracts/storage.gateway';
import { StorageError } from '../errors/storage.error';
import type {
  SignedDownloadUrlResult,
  StorageConfig,
  StorageUploadInput,
  StoredObjectMetadata,
  StoredObjectStream,
  ValidatedUploadSink,
} from '../types/storage.types';
import { assertValidKeyPrefix, generateOpaqueObjectKey } from '../utils/object-key.util';
import { checkS3BucketHealth, ensurePrivateBucket } from '../utils/s3-bucket.util';
import { extractS3ErrorCode, mapS3Error } from '../utils/s3-error.util';
import { openS3MultipartSession, putSingleS3Object } from '../utils/s3-multipart.util';
import { deleteS3Object, getS3SignedDownloadUrl } from '../utils/s3-object-access.util';
import { getS3ObjectStream, headS3Object } from '../utils/s3-object-ops.util';
import { consumeValidatedUploadStream } from '../utils/upload-stream.util';

type UploadTracker = {
  objectKey: string;
  resultMetadata: StoredObjectMetadata | null;
};

export class S3StorageAdapter
  extends StorageGateway
  implements OnModuleInit, OnApplicationShutdown
{
  private readonly logger = new Logger(S3StorageAdapter.name);

  constructor(
    private readonly client: S3Client,
    private readonly config: StorageConfig,
  ) {
    super();
  }

  isConfigured(): boolean {
    return true;
  }

  async onModuleInit(): Promise<void> {
    await this.ensureBucket();
  }

  onApplicationShutdown(): void {
    this.client.destroy();
  }

  async ensureBucket(): Promise<void> {
    await ensurePrivateBucket(this.client, this.config, this.logger);
  }

  async checkHealth(timeoutMs: number): Promise<boolean> {
    return checkS3BucketHealth(this.client, this.config, timeoutMs);
  }

  async uploadStream(input: StorageUploadInput): Promise<StoredObjectMetadata> {
    const prefix = assertValidKeyPrefix(input.policy.prefix);
    const disposition = input.policy.contentDisposition ?? STORAGE_DEFAULT_CONTENT_DISPOSITION;
    const tracker: UploadTracker = { objectKey: '', resultMetadata: null };

    try {
      const summary = await consumeValidatedUploadStream(
        input.stream,
        input.policy,
        this.createUploadSink(prefix, disposition, tracker),
      );

      return (
        tracker.resultMetadata ?? {
          key: tracker.objectKey,
          sizeBytes: summary.sizeBytes,
          contentType: summary.mimeType,
        }
      );
    } catch (error) {
      await this.cleanupFailedUpload(tracker.objectKey, tracker.resultMetadata, error);
      throw error instanceof StorageError
        ? error
        : mapS3Error(error, STORAGE_ERROR_CODE.UPLOAD_FAILED, STORAGE_MESSAGES.UPLOAD_FAILED);
    }
  }

  headObject(key: string): Promise<StoredObjectMetadata> {
    return headS3Object(this.client, this.config, key);
  }

  getObjectStream(key: string): Promise<StoredObjectStream> {
    return getS3ObjectStream(this.client, this.config, key);
  }

  getSignedDownloadUrl(key: string, ttlSeconds?: number): Promise<SignedDownloadUrlResult> {
    return getS3SignedDownloadUrl(this.client, this.config, this.logger, key, ttlSeconds);
  }

  deleteObject(key: string): Promise<void> {
    return deleteS3Object(this.client, this.config, this.logger, key);
  }

  private createUploadSink(
    prefix: string,
    disposition: string,
    tracker: UploadTracker,
  ): ValidatedUploadSink {
    return {
      putSingle: async (mimeType, body) => {
        tracker.objectKey = generateOpaqueObjectKey(prefix, mimeType);
        tracker.resultMetadata = await putSingleS3Object(
          this.client,
          this.config,
          tracker.objectKey,
          mimeType,
          disposition,
          body,
        );
      },
      startMultipart: async (mimeType) => {
        tracker.objectKey = generateOpaqueObjectKey(prefix, mimeType);
        const session = await openS3MultipartSession(
          this.client,
          this.config,
          this.logger,
          tracker.objectKey,
          mimeType,
          disposition,
        );
        return {
          uploadPart: session.uploadPart,
          complete: async () => {
            tracker.resultMetadata = await session.complete();
          },
          abort: session.abort,
        };
      },
    };
  }

  private async cleanupFailedUpload(
    objectKey: string,
    resultMetadata: StoredObjectMetadata | null,
    error: unknown,
  ): Promise<void> {
    if (objectKey.length > 0 && resultMetadata === null) {
      await this.deleteObject(objectKey).catch((cleanupError) => {
        this.logger.warn(
          `${STORAGE_LOG_MESSAGES.ORPHAN_CLEANUP_FAILED}: ${objectKey} (${extractS3ErrorCode(cleanupError)})`,
        );
      });
    }

    if (!(error instanceof StorageError)) {
      this.logger.error(
        `${STORAGE_LOG_MESSAGES.OPERATION_FAILED}: uploadStream, code ${extractS3ErrorCode(error)}`,
      );
    }
  }
}
