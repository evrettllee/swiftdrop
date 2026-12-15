import { existsSync } from 'node:fs';
import { Logger } from '@nestjs/common';
import {
  ENV_FILE_PATH,
  ENV_KEYS,
  S3_DEFAULT_FORCE_PATH_STYLE,
  S3_DEFAULT_SIGNED_URL_TTL_SECONDS,
  S3_DEFAULT_TIMEOUT_MS,
} from '@/config/env.constants';
import { createS3Client } from '../storage.module';
import type { StorageConfig } from '../types/storage.types';
import { ensurePrivateBucket } from '../utils/s3-bucket.util';

const INIT_BUCKET_LOG_CONTEXT = 'StorageInit';
const INIT_ENDPOINT_ENV_KEY = 'S3_INIT_ENDPOINT';

if (existsSync(ENV_FILE_PATH)) {
  process.loadEnvFile(ENV_FILE_PATH);
}

function requireEnv(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) {
    throw new Error(`${name} is required`);
  }
  return value;
}

function resolveInitConfig(): StorageConfig {
  const endpoint = process.env[INIT_ENDPOINT_ENV_KEY]?.trim() || requireEnv(ENV_KEYS.S3_ENDPOINT);

  return {
    endpoint,
    region: requireEnv(ENV_KEYS.S3_REGION),
    bucket: requireEnv(ENV_KEYS.S3_BUCKET),
    accessKey: requireEnv(ENV_KEYS.S3_ACCESS_KEY),
    secretKey: requireEnv(ENV_KEYS.S3_SECRET_KEY),
    forcePathStyle: S3_DEFAULT_FORCE_PATH_STYLE,
    timeoutMs: S3_DEFAULT_TIMEOUT_MS,
    signedUrlTtlSeconds: S3_DEFAULT_SIGNED_URL_TTL_SECONDS,
    isProduction: false,
  };
}

async function main(): Promise<void> {
  const logger = new Logger(INIT_BUCKET_LOG_CONTEXT);
  const config = resolveInitConfig();
  const client = createS3Client(config);

  try {
    await ensurePrivateBucket(client, config, logger);
  } finally {
    client.destroy();
  }
}

main().catch((error: unknown) => {
  Logger.error(
    error instanceof Error ? error.message : 'Bucket initialization failed',
    INIT_BUCKET_LOG_CONTEXT,
  );
  process.exitCode = 1;
});
