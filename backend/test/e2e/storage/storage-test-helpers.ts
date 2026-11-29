import { existsSync, readFileSync } from 'node:fs';
import { Readable } from 'node:stream';
import { parseEnv } from 'node:util';
import { ConfigModule } from '@nestjs/config';
import { Test, type TestingModule } from '@nestjs/testing';
import { ENV_FILE_PATH, ENV_KEYS } from '@/config/env.constants';
import { validateEnv } from '@/config/env.validation';
import { STORAGE_MIME_TYPE } from '@/integrations/storage/constants/storage.constants';
import { StorageService } from '@/integrations/storage/services/storage.service';
import { StorageModule } from '@/integrations/storage/storage.module';
import type { StorageMimeType } from '@/integrations/storage/types/storage.types';

const TEST_BUCKET_SUFFIX = '-test';
const DEFAULT_TEST_BUCKET = 'swiftdrop-test';
const DEFAULT_TEST_REGION = 'us-east-1';

export const JPEG_FIXTURE = Buffer.concat([
  Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01]),
  Buffer.from('swiftdrop-jpeg-payload', 'utf8'),
]);

export const PNG_FIXTURE = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d]),
  Buffer.from('IHDRswiftdrop-png-payload', 'utf8'),
]);

export const WEBP_FIXTURE = Buffer.concat([
  Buffer.from('RIFF\x28\x00\x00\x00WEBPVP8 ', 'latin1'),
  Buffer.from('swiftdrop-webp-payload', 'utf8'),
]);

export const ALL_IMAGE_MIME_TYPES: readonly StorageMimeType[] = [
  STORAGE_MIME_TYPE.JPEG,
  STORAGE_MIME_TYPE.PNG,
  STORAGE_MIME_TYPE.WEBP,
];

function applyIfEmpty(key: string, value: string | undefined): void {
  if (!process.env[key]?.trim() && value?.trim()) {
    process.env[key] = value.trim();
  }
}

export function ensureStorageTestEnv(): { endpoint: string; bucket: string } {
  if (
    process.env.CI !== 'true' &&
    !process.env[ENV_KEYS.S3_ENDPOINT]?.trim() &&
    existsSync(ENV_FILE_PATH)
  ) {
    const fileValues = parseEnv(readFileSync(ENV_FILE_PATH, 'utf8'));
    applyIfEmpty(ENV_KEYS.S3_ENDPOINT, fileValues[ENV_KEYS.S3_ENDPOINT]);
    applyIfEmpty(ENV_KEYS.S3_REGION, fileValues[ENV_KEYS.S3_REGION] ?? DEFAULT_TEST_REGION);
    applyIfEmpty(ENV_KEYS.S3_ACCESS_KEY, fileValues[ENV_KEYS.S3_ACCESS_KEY]);
    applyIfEmpty(ENV_KEYS.S3_SECRET_KEY, fileValues[ENV_KEYS.S3_SECRET_KEY]);
  }

  const configuredBucket = process.env[ENV_KEYS.S3_BUCKET]?.trim();
  if (!configuredBucket) {
    process.env[ENV_KEYS.S3_BUCKET] = DEFAULT_TEST_BUCKET;
  } else if (!configuredBucket.endsWith(TEST_BUCKET_SUFFIX)) {
    process.env[ENV_KEYS.S3_BUCKET] = `${configuredBucket}${TEST_BUCKET_SUFFIX}`;
  }

  const endpoint = process.env[ENV_KEYS.S3_ENDPOINT]?.trim() ?? '';
  const bucket = process.env[ENV_KEYS.S3_BUCKET]?.trim() ?? '';

  if (
    !endpoint ||
    !process.env[ENV_KEYS.S3_ACCESS_KEY]?.trim() ||
    !process.env[ENV_KEYS.S3_SECRET_KEY]?.trim()
  ) {
    throw new Error('Storage integration tests require S3_* environment variables');
  }

  if (!bucket.endsWith(TEST_BUCKET_SUFFIX)) {
    throw new Error(`Storage integration test bucket must end with "${TEST_BUCKET_SUFFIX}"`);
  }

  return { endpoint: endpoint.replace(/\/+$/, ''), bucket };
}

export async function createStorageTestContext(): Promise<{
  moduleRef: TestingModule;
  storage: StorageService;
  endpoint: string;
  bucket: string;
}> {
  const { endpoint, bucket } = ensureStorageTestEnv();
  const moduleRef = await Test.createTestingModule({
    imports: [
      ConfigModule.forRoot({
        isGlobal: true,
        ignoreEnvFile: true,
        validate: validateEnv,
      }),
      StorageModule,
    ],
  }).compile();

  await moduleRef.init();

  return {
    moduleRef,
    storage: moduleRef.get(StorageService),
    endpoint,
    bucket,
  };
}

export async function collectReadableBytes(stream: Readable): Promise<Buffer> {
  const chunks: Buffer[] = [];

  for await (const chunk of stream) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }

  return Buffer.concat(chunks);
}
