import { GetObjectCommand, HeadObjectCommand, type S3Client } from '@aws-sdk/client-s3';
import { Readable } from 'node:stream';
import {
  STORAGE_ERROR_CODE,
  STORAGE_MESSAGES,
  STORAGE_OCTET_STREAM_CONTENT_TYPE,
} from '../constants/storage.constants';
import { StorageObjectNotFoundError } from '../errors/storage.error';
import type {
  StorageConfig,
  StoredObjectMetadata,
  StoredObjectStream,
} from '../types/storage.types';
import { assertValidObjectKey } from './object-key.util';
import { mapS3Error } from './s3-error.util';

async function toReadableStream(body: unknown): Promise<Readable | null> {
  if (body instanceof Readable) {
    return body;
  }

  if (
    typeof body === 'object' &&
    body !== null &&
    'transformToByteArray' in body &&
    typeof body.transformToByteArray === 'function'
  ) {
    const bytes: unknown = await body.transformToByteArray();

    if (bytes instanceof Uint8Array) {
      return Readable.from(bytes);
    }
  }

  return null;
}

export async function headS3Object(
  client: S3Client,
  config: StorageConfig,
  key: string,
): Promise<StoredObjectMetadata> {
  const safeKey = assertValidObjectKey(key);

  try {
    const response = await client.send(
      new HeadObjectCommand({ Bucket: config.bucket, Key: safeKey }),
      { abortSignal: AbortSignal.timeout(config.timeoutMs) },
    );

    return {
      key: safeKey,
      sizeBytes: response.ContentLength ?? 0,
      contentType: response.ContentType ?? STORAGE_OCTET_STREAM_CONTENT_TYPE,
      etag: response.ETag,
      lastModified: response.LastModified,
    };
  } catch (error) {
    throw mapS3Error(error, STORAGE_ERROR_CODE.UNAVAILABLE, STORAGE_MESSAGES.UNAVAILABLE);
  }
}

export async function getS3ObjectStream(
  client: S3Client,
  config: StorageConfig,
  key: string,
): Promise<StoredObjectStream> {
  const safeKey = assertValidObjectKey(key);

  try {
    const response = await client.send(
      new GetObjectCommand({ Bucket: config.bucket, Key: safeKey }),
      { abortSignal: AbortSignal.timeout(config.timeoutMs) },
    );
    const stream = await toReadableStream(response.Body);

    if (stream === null) {
      throw new StorageObjectNotFoundError(
        STORAGE_ERROR_CODE.OBJECT_NOT_FOUND,
        STORAGE_MESSAGES.OBJECT_NOT_FOUND,
      );
    }

    return {
      stream,
      sizeBytes: response.ContentLength ?? 0,
      contentType: response.ContentType ?? STORAGE_OCTET_STREAM_CONTENT_TYPE,
      etag: response.ETag,
      contentDisposition: response.ContentDisposition,
    };
  } catch (error) {
    throw mapS3Error(error, STORAGE_ERROR_CODE.UNAVAILABLE, STORAGE_MESSAGES.UNAVAILABLE);
  }
}
