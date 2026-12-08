import {
  AbortMultipartUploadCommand,
  CompleteMultipartUploadCommand,
  type CompletedPart,
  CreateMultipartUploadCommand,
  PutObjectCommand,
  type S3Client,
  UploadPartCommand,
} from '@aws-sdk/client-s3';
import type { Logger } from '@nestjs/common';
import {
  STORAGE_CACHE_CONTROL_PRIVATE,
  STORAGE_ERROR_CODE,
  STORAGE_LOG_MESSAGES,
  STORAGE_MESSAGES,
} from '../constants/storage.constants';
import { StorageOperationError } from '../errors/storage.error';
import type {
  MultipartSession,
  StorageConfig,
  StorageMimeType,
  StoredObjectMetadata,
} from '../types/storage.types';
import { extractS3ErrorCode } from './s3-error.util';

export type ActiveMultipartSession = Omit<MultipartSession, 'complete'> & {
  complete: () => Promise<StoredObjectMetadata>;
};

async function uploadMultipartPart(
  client: S3Client,
  config: StorageConfig,
  key: string,
  uploadId: string,
  partNumber: number,
  body: Buffer,
): Promise<CompletedPart> {
  const uploaded = await client.send(
    new UploadPartCommand({
      Bucket: config.bucket,
      Key: key,
      UploadId: uploadId,
      PartNumber: partNumber,
      Body: body,
      ContentLength: body.byteLength,
    }),
    { abortSignal: AbortSignal.timeout(config.timeoutMs) },
  );

  return { PartNumber: partNumber, ETag: uploaded.ETag };
}

async function completeMultipartUpload(
  client: S3Client,
  config: StorageConfig,
  key: string,
  uploadId: string,
  parts: readonly CompletedPart[],
  mimeType: StorageMimeType,
  totalBytes: number,
): Promise<StoredObjectMetadata> {
  const completed = await client.send(
    new CompleteMultipartUploadCommand({
      Bucket: config.bucket,
      Key: key,
      UploadId: uploadId,
      MultipartUpload: { Parts: [...parts] },
    }),
    { abortSignal: AbortSignal.timeout(config.timeoutMs) },
  );

  return { key, sizeBytes: totalBytes, contentType: mimeType, etag: completed.ETag };
}

async function abortMultipartUpload(
  client: S3Client,
  config: StorageConfig,
  logger: Logger,
  key: string,
  uploadId: string,
): Promise<void> {
  await client
    .send(
      new AbortMultipartUploadCommand({ Bucket: config.bucket, Key: key, UploadId: uploadId }),
      { abortSignal: AbortSignal.timeout(config.timeoutMs) },
    )
    .catch((abortError) => {
      logger.warn(
        `${STORAGE_LOG_MESSAGES.ORPHAN_ABORT_FAILED}: ${key} (${extractS3ErrorCode(abortError)})`,
      );
    });
}

export async function putSingleS3Object(
  client: S3Client,
  config: StorageConfig,
  key: string,
  mimeType: StorageMimeType,
  contentDisposition: string,
  body: Buffer,
): Promise<StoredObjectMetadata> {
  const response = await client.send(
    new PutObjectCommand({
      Bucket: config.bucket,
      Key: key,
      Body: body,
      ContentLength: body.byteLength,
      ContentType: mimeType,
      ContentDisposition: contentDisposition,
      CacheControl: STORAGE_CACHE_CONTROL_PRIVATE,
    }),
    { abortSignal: AbortSignal.timeout(config.timeoutMs) },
  );

  return { key, sizeBytes: body.byteLength, contentType: mimeType, etag: response.ETag };
}

export async function openS3MultipartSession(
  client: S3Client,
  config: StorageConfig,
  logger: Logger,
  key: string,
  mimeType: StorageMimeType,
  contentDisposition: string,
): Promise<ActiveMultipartSession> {
  const created = await client.send(
    new CreateMultipartUploadCommand({
      Bucket: config.bucket,
      Key: key,
      ContentType: mimeType,
      ContentDisposition: contentDisposition,
      CacheControl: STORAGE_CACHE_CONTROL_PRIVATE,
    }),
    { abortSignal: AbortSignal.timeout(config.timeoutMs) },
  );
  const uploadId = created.UploadId;

  if (!uploadId) {
    throw new StorageOperationError(
      STORAGE_ERROR_CODE.UPLOAD_FAILED,
      STORAGE_MESSAGES.UPLOAD_FAILED,
    );
  }

  const parts: CompletedPart[] = [];
  let totalBytes = 0;

  return {
    uploadPart: async (partNumber: number, body: Buffer) => {
      parts.push(await uploadMultipartPart(client, config, key, uploadId, partNumber, body));
      totalBytes += body.byteLength;
    },
    complete: () =>
      completeMultipartUpload(client, config, key, uploadId, parts, mimeType, totalBytes),
    abort: () => abortMultipartUpload(client, config, logger, key, uploadId),
  };
}
