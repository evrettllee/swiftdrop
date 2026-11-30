import { S3Client } from '@aws-sdk/client-s3';
import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  ENV_KEYS,
  NODE_ENV_PRODUCTION,
  S3_DEFAULT_FORCE_PATH_STYLE,
  S3_DEFAULT_SIGNED_URL_TTL_SECONDS,
  S3_DEFAULT_TIMEOUT_MS,
} from '@/config/env.constants';
import { S3StorageAdapter } from './adapters/s3-storage.adapter';
import { UnconfiguredStorageGateway } from './adapters/unconfigured-storage.gateway';
import { StorageGateway } from './contracts/storage.gateway';
import { StorageService } from './services/storage.service';
import type { StorageConfig } from './types/storage.types';

export function buildStorageConfig(config: ConfigService): StorageConfig | null {
  const endpoint = config.get<string>(ENV_KEYS.S3_ENDPOINT);
  const region = config.get<string>(ENV_KEYS.S3_REGION);
  const bucket = config.get<string>(ENV_KEYS.S3_BUCKET);
  const accessKey = config.get<string>(ENV_KEYS.S3_ACCESS_KEY);
  const secretKey = config.get<string>(ENV_KEYS.S3_SECRET_KEY);
  const isProduction = config.get<string>(ENV_KEYS.NODE_ENV) === NODE_ENV_PRODUCTION;

  if (!endpoint || !region || !bucket || !accessKey || !secretKey) {
    if (isProduction) {
      throw new Error(`${ENV_KEYS.S3_ENDPOINT} and S3 configuration are required in production`);
    }

    return null;
  }

  return {
    endpoint,
    region,
    bucket,
    accessKey,
    secretKey,
    forcePathStyle:
      config.get<boolean>(ENV_KEYS.S3_FORCE_PATH_STYLE) ?? S3_DEFAULT_FORCE_PATH_STYLE,
    timeoutMs: config.get<number>(ENV_KEYS.S3_TIMEOUT_MS) ?? S3_DEFAULT_TIMEOUT_MS,
    signedUrlTtlSeconds:
      config.get<number>(ENV_KEYS.S3_SIGNED_URL_TTL_SECONDS) ?? S3_DEFAULT_SIGNED_URL_TTL_SECONDS,
    isProduction,
  };
}

export function createS3Client(storageConfig: StorageConfig): S3Client {
  return new S3Client({
    endpoint: storageConfig.endpoint,
    region: storageConfig.region,
    forcePathStyle: storageConfig.forcePathStyle,
    credentials: {
      accessKeyId: storageConfig.accessKey,
      secretAccessKey: storageConfig.secretKey,
    },
    requestHandler: {
      connectionTimeout: storageConfig.timeoutMs,
      requestTimeout: storageConfig.timeoutMs,
      throwOnRequestTimeout: true,
    },
  });
}

export function createStorageGateway(config: ConfigService): StorageGateway {
  const storageConfig = buildStorageConfig(config);

  if (storageConfig === null) {
    return new UnconfiguredStorageGateway();
  }

  return new S3StorageAdapter(createS3Client(storageConfig), storageConfig);
}

@Module({
  providers: [
    { provide: StorageGateway, inject: [ConfigService], useFactory: createStorageGateway },
    StorageService,
  ],
  exports: [StorageService, StorageGateway],
})
export class StorageModule {}
