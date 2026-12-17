import { Injectable, Logger } from '@nestjs/common';
import { STORAGE_LOG_MESSAGES } from '../constants/storage.constants';
import { StorageGateway } from '../contracts/storage.gateway';
import { StorageError } from '../errors/storage.error';
import type {
  SignedDownloadUrlResult,
  StorageUploadInput,
  StoredObjectMetadata,
  StoredObjectStream,
} from '../types/storage.types';

@Injectable()
export class StorageService {
  private readonly logger = new Logger(StorageService.name);

  constructor(private readonly gateway: StorageGateway) {}

  isConfigured(): boolean {
    return this.gateway.isConfigured();
  }

  async ensureBucket(): Promise<void> {
    await this.gateway.ensureBucket();
  }

  async checkHealth(timeoutMs: number): Promise<boolean> {
    return this.gateway.checkHealth(timeoutMs);
  }

  async uploadStream(input: StorageUploadInput): Promise<StoredObjectMetadata> {
    return this.gateway.uploadStream(input);
  }

  async headObject(key: string): Promise<StoredObjectMetadata> {
    return this.gateway.headObject(key);
  }

  async getObjectStream(key: string): Promise<StoredObjectStream> {
    return this.gateway.getObjectStream(key);
  }

  async getSignedDownloadUrl(key: string, ttlSeconds?: number): Promise<SignedDownloadUrlResult> {
    return this.gateway.getSignedDownloadUrl(key, ttlSeconds);
  }

  async deleteObject(key: string): Promise<void> {
    await this.gateway.deleteObject(key);
  }

  async deleteObjectSafely(key: string, reason: string): Promise<boolean> {
    try {
      await this.gateway.deleteObject(key);
      return true;
    } catch (error) {
      const code = error instanceof StorageError ? error.code : 'unknown';
      this.logger.error(
        `${STORAGE_LOG_MESSAGES.ORPHAN_CLEANUP_FAILED}: ${key}, reason=${reason}, code=${code}`,
      );
      return false;
    }
  }
}
