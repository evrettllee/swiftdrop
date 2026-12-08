import type { Readable } from 'node:stream';
import type { STORAGE_MIME_TYPE } from '../constants/storage.constants';

export type StorageMimeType = (typeof STORAGE_MIME_TYPE)[keyof typeof STORAGE_MIME_TYPE];

export type StorageConfig = {
  endpoint: string;
  region: string;
  bucket: string;
  accessKey: string;
  secretKey: string;
  forcePathStyle: boolean;
  timeoutMs: number;
  signedUrlTtlSeconds: number;
  isProduction: boolean;
};

export type StorageUploadPolicy = {
  prefix: string;
  allowedMimeTypes: readonly StorageMimeType[];
  maxBytes: number;
  contentDisposition?: string;
};

export type StorageUploadInput = {
  stream: Readable;
  policy: StorageUploadPolicy;
};

export type StoredObjectMetadata = {
  key: string;
  sizeBytes: number;
  contentType: string;
  etag?: string;
  lastModified?: Date;
};

export type StoredObjectStream = {
  stream: Readable;
  sizeBytes: number;
  contentType: string;
  etag?: string;
  contentDisposition?: string;
};

export type SignedDownloadUrlResult = {
  url: string;
  expiresInSeconds: number;
};

export type MultipartSession = {
  uploadPart: (partNumber: number, body: Buffer) => Promise<void>;
  complete: () => Promise<void>;
  abort: () => Promise<void>;
};

export type ValidatedUploadSink = {
  putSingle: (mimeType: StorageMimeType, body: Buffer) => Promise<void>;
  startMultipart: (mimeType: StorageMimeType) => Promise<MultipartSession>;
};

export type ValidatedUploadSummary = {
  mimeType: StorageMimeType;
  sizeBytes: number;
};
