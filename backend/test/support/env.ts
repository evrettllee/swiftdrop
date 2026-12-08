import { existsSync, readFileSync } from 'node:fs';
import { parseEnv } from 'node:util';
import { ENV_FILE_PATH, ENV_KEYS } from '@/config/env.constants';
import { TEST_DATABASE_ENV_NAME, TEST_DB_NAME_SUFFIX, TEST_OTP_HMAC_SECRET } from './constants';

const STORAGE_ENV_KEYS = [
  ENV_KEYS.S3_ENDPOINT,
  ENV_KEYS.S3_REGION,
  ENV_KEYS.S3_BUCKET,
  ENV_KEYS.S3_ACCESS_KEY,
  ENV_KEYS.S3_SECRET_KEY,
  ENV_KEYS.S3_FORCE_PATH_STYLE,
  ENV_KEYS.S3_TIMEOUT_MS,
  ENV_KEYS.S3_SIGNED_URL_TTL_SECONDS,
] as const;

function withoutStorageEnv(
  values: Record<string, string | undefined>,
): Record<string, string | undefined> {
  const keys: readonly string[] = STORAGE_ENV_KEYS;
  return Object.fromEntries(Object.entries(values).filter(([key]) => !keys.includes(key)));
}

function clearUnsetStorageEnv(explicitProcessEnv: NodeJS.ProcessEnv): void {
  for (const key of STORAGE_ENV_KEYS) {
    if (!explicitProcessEnv[key]?.trim()) {
      process.env[key] = '';
    }
  }
}

// Loads the root .env without overriding variables already set, then points the app at the test database.
export function loadTestEnv(): void {
  const explicitProcessEnv = { ...process.env };

  if (existsSync(ENV_FILE_PATH)) {
    const fileValues = withoutStorageEnv(parseEnv(readFileSync(ENV_FILE_PATH, 'utf8')));
    process.env = { ...fileValues, ...process.env };
  }

  clearUnsetStorageEnv(explicitProcessEnv);

  const testDatabaseUrl = process.env[TEST_DATABASE_ENV_NAME];

  if (!testDatabaseUrl) {
    throw new Error(`${TEST_DATABASE_ENV_NAME} is required to run e2e tests`);
  }

  if (!new URL(testDatabaseUrl).pathname.endsWith(TEST_DB_NAME_SUFFIX)) {
    throw new Error(`Test database name must end with "${TEST_DB_NAME_SUFFIX}"`);
  }

  process.env.DATABASE_URL = testDatabaseUrl;
  if (!process.env[ENV_KEYS.OTP_HMAC_SECRET]?.trim()) {
    process.env[ENV_KEYS.OTP_HMAC_SECRET] = TEST_OTP_HMAC_SECRET;
  }
}
