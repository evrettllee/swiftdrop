import { STORAGE_ERROR_CODE, STORAGE_MESSAGES } from '../constants/storage.constants';
import { StorageGateway } from '../contracts/storage.gateway';
import { StorageUnavailableError } from '../errors/storage.error';
import type {
  SignedDownloadUrlResult,
  StorageUploadInput,
  StoredObjectMetadata,
  StoredObjectStream,
} from '../types/storage.types';

function unconfiguredError(): StorageUnavailableError {
  return new StorageUnavailableError(
    STORAGE_ERROR_CODE.UNCONFIGURED,
    STORAGE_MESSAGES.UNCONFIGURED,
  );
}

export class UnconfiguredStorageGateway extends StorageGateway {
  isConfigured(): boolean {
    return false;
  }

  ensureBucket(): Promise<void> {
    return Promise.reject(unconfiguredError());
  }

  checkHealth(_timeoutMs: number): Promise<boolean> {
    return Promise.resolve(false);
  }

  uploadStream(_input: StorageUploadInput): Promise<StoredObjectMetadata> {
    return Promise.reject(unconfiguredError());
  }

  headObject(_key: string): Promise<StoredObjectMetadata> {
    return Promise.reject(unconfiguredError());
  }

  getObjectStream(_key: string): Promise<StoredObjectStream> {
    return Promise.reject(unconfiguredError());
  }

  getSignedDownloadUrl(_key: string, _ttlSeconds?: number): Promise<SignedDownloadUrlResult> {
    return Promise.reject(unconfiguredError());
  }

  deleteObject(_key: string): Promise<void> {
    return Promise.reject(unconfiguredError());
  }
}
