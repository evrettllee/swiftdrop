import {
  ENV_KEYS,
  S3_DEFAULT_FORCE_PATH_STYLE,
  S3_DEFAULT_SIGNED_URL_TTL_SECONDS,
  S3_DEFAULT_TIMEOUT_MS,
} from './env.constants';
import { validateEnv } from './env.validation';

const BASE_CONFIG: Record<string, unknown> = {
  [ENV_KEYS.NODE_ENV]: 'development',
  [ENV_KEYS.APP_URL]: 'http://localhost:5173',
  [ENV_KEYS.DATABASE_URL]: 'postgresql://user:password@localhost:5432/db',
  [ENV_KEYS.OSRM_URL]: 'http://localhost:5000',
  [ENV_KEYS.JWT_ACCESS_SECRET]: 'unit-test-secret-that-is-long-enough',
  [ENV_KEYS.OTP_HMAC_SECRET]: 'unit-test-otp-hmac-secret-long-enough',
  [ENV_KEYS.GOOGLE_CLIENT_ID]: 'google-id',
  [ENV_KEYS.GOOGLE_CLIENT_SECRET]: 'google-secret',
  [ENV_KEYS.GOOGLE_CALLBACK_URL]: 'http://localhost:5173/api/auth/google/callback',
  [ENV_KEYS.YANDEX_CLIENT_ID]: 'yandex-id',
  [ENV_KEYS.YANDEX_CLIENT_SECRET]: 'yandex-secret',
  [ENV_KEYS.YANDEX_CALLBACK_URL]: 'http://localhost:5173/api/auth/yandex/callback',
  [ENV_KEYS.STRIPE_SECRET_KEY]: 'sk_test_unit',
  [ENV_KEYS.STRIPE_WEBHOOK_SECRET]: 'whsec_unit',
};

const PROD_BASE_CONFIG: Record<string, unknown> = {
  ...BASE_CONFIG,
  [ENV_KEYS.NODE_ENV]: 'production',
  [ENV_KEYS.APP_URL]: 'https://swiftdrop.example',
  [ENV_KEYS.GOOGLE_CALLBACK_URL]: 'https://swiftdrop.example/api/auth/google/callback',
  [ENV_KEYS.YANDEX_CALLBACK_URL]: 'https://swiftdrop.example/api/auth/yandex/callback',
};

const MAIL_CONFIG: Record<string, unknown> = {
  [ENV_KEYS.MAIL_HOST]: 'smtp.example.com',
  [ENV_KEYS.MAIL_PORT]: '465',
  [ENV_KEYS.MAIL_SECURE]: 'true',
  [ENV_KEYS.MAIL_USER]: 'user',
  [ENV_KEYS.MAIL_PASSWORD]: 'password',
  [ENV_KEYS.MAIL_FROM]: 'SwiftDrop <no-reply@example.com>',
};

const CORE_STORAGE_KEYS = [
  ENV_KEYS.S3_ENDPOINT,
  ENV_KEYS.S3_REGION,
  ENV_KEYS.S3_BUCKET,
  ENV_KEYS.S3_ACCESS_KEY,
  ENV_KEYS.S3_SECRET_KEY,
] as const;

const DEV_STORAGE_CONFIG: Record<string, unknown> = {
  [ENV_KEYS.S3_ENDPOINT]: 'http://localhost:9000',
  [ENV_KEYS.S3_REGION]: 'us-east-1',
  [ENV_KEYS.S3_BUCKET]: 'swiftdrop',
  [ENV_KEYS.S3_ACCESS_KEY]: 'swiftdrop',
  [ENV_KEYS.S3_SECRET_KEY]: 'swiftdrop123',
};

const PROD_STORAGE_CONFIG: Record<string, unknown> = {
  [ENV_KEYS.S3_ENDPOINT]: 'https://storage.swiftdrop.example',
  [ENV_KEYS.S3_REGION]: 'eu-central-1',
  [ENV_KEYS.S3_BUCKET]: 'swiftdrop-prod',
  [ENV_KEYS.S3_ACCESS_KEY]: 'prod-access-key',
  [ENV_KEYS.S3_SECRET_KEY]: 'prod-secret-key-value',
};

function without(config: Record<string, unknown>, key: string): Record<string, unknown> {
  return Object.fromEntries(Object.entries(config).filter(([name]) => name !== key));
}

describe('validateEnv storage configuration', () => {
  it.each(['development', 'test'])(
    'should allow unconfigured storage when NODE_ENV=%s',
    (nodeEnv) => {
      expect(() => validateEnv({ ...BASE_CONFIG, [ENV_KEYS.NODE_ENV]: nodeEnv })).not.toThrow();
    },
  );

  it.each(CORE_STORAGE_KEYS)('should refuse production startup when %s is missing', (key) => {
    const config = {
      ...PROD_BASE_CONFIG,
      ...MAIL_CONFIG,
      ...PROD_STORAGE_CONFIG,
    };

    expect(() => validateEnv(without(config, key))).toThrow(key);
  });

  it('should require https endpoint in production', () => {
    const config = {
      ...PROD_BASE_CONFIG,
      ...MAIL_CONFIG,
      ...PROD_STORAGE_CONFIG,
      [ENV_KEYS.S3_ENDPOINT]: 'http://storage.swiftdrop.example',
    };

    expect(() => validateEnv(config)).toThrow(ENV_KEYS.S3_ENDPOINT);
  });

  it.each([
    [ENV_KEYS.S3_ACCESS_KEY, 'swiftdrop'],
    [ENV_KEYS.S3_ACCESS_KEY, 'swiftdrop123'],
    [ENV_KEYS.S3_SECRET_KEY, 'swiftdrop'],
    [ENV_KEYS.S3_SECRET_KEY, 'swiftdrop123'],
  ])('should reject known development credential %s=%s in production', (key, value) => {
    const config = {
      ...PROD_BASE_CONFIG,
      ...MAIL_CONFIG,
      ...PROD_STORAGE_CONFIG,
      [key]: value,
    };

    expect(() => validateEnv(config)).toThrow(key);
  });

  it.each(CORE_STORAGE_KEYS)(
    'should reject partial storage configuration in development when %s is missing',
    (key) => {
      expect(() => validateEnv(without({ ...BASE_CONFIG, ...DEV_STORAGE_CONFIG }, key))).toThrow(
        key,
      );
    },
  );

  it('should reject partial storage configuration when only optional storage variable is set', () => {
    expect(() => validateEnv({ ...BASE_CONFIG, [ENV_KEYS.S3_TIMEOUT_MS]: '5000' })).toThrow(
      ENV_KEYS.S3_ENDPOINT,
    );
  });

  it('should apply defaults for optional storage parameters', () => {
    const validated = validateEnv({ ...BASE_CONFIG, ...DEV_STORAGE_CONFIG });

    expect(validated).toMatchObject({
      [ENV_KEYS.S3_FORCE_PATH_STYLE]: S3_DEFAULT_FORCE_PATH_STYLE,
      [ENV_KEYS.S3_TIMEOUT_MS]: S3_DEFAULT_TIMEOUT_MS,
      [ENV_KEYS.S3_SIGNED_URL_TTL_SECONDS]: S3_DEFAULT_SIGNED_URL_TTL_SECONDS,
    });
  });

  it('should parse explicit valid optional storage parameters', () => {
    const validated = validateEnv({
      ...BASE_CONFIG,
      ...DEV_STORAGE_CONFIG,
      [ENV_KEYS.S3_FORCE_PATH_STYLE]: 'false',
      [ENV_KEYS.S3_TIMEOUT_MS]: '15000',
      [ENV_KEYS.S3_SIGNED_URL_TTL_SECONDS]: '120',
    });

    expect(validated).toMatchObject({
      [ENV_KEYS.S3_FORCE_PATH_STYLE]: false,
      [ENV_KEYS.S3_TIMEOUT_MS]: 15_000,
      [ENV_KEYS.S3_SIGNED_URL_TTL_SECONDS]: 120,
    });
  });

  it.each([
    [ENV_KEYS.S3_FORCE_PATH_STYLE, 'yes'],
    [ENV_KEYS.S3_TIMEOUT_MS, '500'],
    [ENV_KEYS.S3_TIMEOUT_MS, '120000'],
    [ENV_KEYS.S3_SIGNED_URL_TTL_SECONDS, '0'],
    [ENV_KEYS.S3_SIGNED_URL_TTL_SECONDS, '301'],
    [ENV_KEYS.S3_BUCKET, 'Invalid_Bucket'],
  ])('should reject invalid storage option %s=%s', (key, value) => {
    expect(() => validateEnv({ ...BASE_CONFIG, ...DEV_STORAGE_CONFIG, [key]: value })).toThrow(key);
  });
});
