import type {
  SignedDownloadUrlResult,
  StorageUploadInput,
  StoredObjectMetadata,
  StoredObjectStream,
} from '../types/storage.types';

export abstract class StorageGateway {
  abstract isConfigured(): boolean;
  abstract ensureBucket(): Promise<void>;
  abstract checkHealth(timeoutMs: number): Promise<boolean>;
  abstract uploadStream(input: StorageUploadInput): Promise<StoredObjectMetadata>;
  abstract headObject(key: string): Promise<StoredObjectMetadata>;
  abstract getObjectStream(key: string): Promise<StoredObjectStream>;
  abstract getSignedDownloadUrl(key: string, ttlSeconds?: number): Promise<SignedDownloadUrlResult>;
  abstract deleteObject(key: string): Promise<void>;
}
