import { ENV_KEYS, NODE_ENV_VALUES } from './env.constants';
import { validateEnv } from './env.validation';

// A complete configuration with placeholder values that pass the checks.
const VALID_CONFIG: Record<string, unknown> = {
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

const MAIL_CONFIG: Record<string, unknown> = {
  [ENV_KEYS.MAIL_HOST]: 'smtp.example.com',
  [ENV_KEYS.MAIL_PORT]: '465',
  [ENV_KEYS.MAIL_SECURE]: 'true',
  [ENV_KEYS.MAIL_USER]: 'user',
  [ENV_KEYS.MAIL_PASSWORD]: 'password',
  [ENV_KEYS.MAIL_FROM]: 'SwiftDrop <no-reply@example.com>',
};

const MAIL_KEYS = [
  ENV_KEYS.MAIL_HOST,
  ENV_KEYS.MAIL_PORT,
  ENV_KEYS.MAIL_SECURE,
  ENV_KEYS.MAIL_USER,
  ENV_KEYS.MAIL_PASSWORD,
  ENV_KEYS.MAIL_FROM,
];

const PROD_STORAGE_AND_URLS: Record<string, unknown> = {
  ...VALID_CONFIG,
  ...MAIL_CONFIG,
  [ENV_KEYS.NODE_ENV]: 'production',
  [ENV_KEYS.APP_URL]: 'https://example.com',
  [ENV_KEYS.GOOGLE_CALLBACK_URL]: 'https://example.com/api/auth/google/callback',
  [ENV_KEYS.YANDEX_CALLBACK_URL]: 'https://example.com/api/auth/yandex/callback',
  [ENV_KEYS.S3_ENDPOINT]: 'https://storage.example.com',
  [ENV_KEYS.S3_REGION]: 'eu-central-1',
  [ENV_KEYS.S3_BUCKET]: 'swiftdrop-prod',
  [ENV_KEYS.S3_ACCESS_KEY]: 'prod-access-key',
  [ENV_KEYS.S3_SECRET_KEY]: 'prod-secret-key',
};

function without(config: Record<string, unknown>, key: string): Record<string, unknown> {
  return Object.fromEntries(Object.entries(config).filter(([name]) => name !== key));
}

describe('validateEnv', () => {
  it.each(NODE_ENV_VALUES)('should accept NODE_ENV=%s', (nodeEnv) => {
    const config =
      nodeEnv === 'production'
        ? PROD_STORAGE_AND_URLS
        : { ...VALID_CONFIG, ...MAIL_CONFIG, [ENV_KEYS.NODE_ENV]: nodeEnv };

    expect(() => validateEnv(config)).not.toThrow();
  });

  it.each(MAIL_KEYS)('should refuse to start in production when %s is missing', (key) => {
    expect(() => validateEnv(without(PROD_STORAGE_AND_URLS, key))).toThrow(key);
  });

  it.each(['', '   '])(
    'should refuse to start in production when MAIL_HOST is %j instead of logging mails',
    (host) => {
      expect(() => validateEnv({ ...PROD_STORAGE_AND_URLS, [ENV_KEYS.MAIL_HOST]: host })).toThrow(
        ENV_KEYS.MAIL_HOST,
      );
    },
  );

  it.each(['development', 'test'])(
    'should start without mail settings when NODE_ENV is %s',
    (nodeEnv) => {
      expect(() => validateEnv({ ...VALID_CONFIG, [ENV_KEYS.NODE_ENV]: nodeEnv })).not.toThrow();
    },
  );

  it.each(MAIL_KEYS)(
    'should start outside production when only %s is missing from the mail settings',
    (key) => {
      expect(() => validateEnv(without({ ...VALID_CONFIG, ...MAIL_CONFIG }, key))).not.toThrow();
    },
  );

  it('should turn the mail port into a number and secure into a boolean when mail is set', () => {
    const result = validateEnv({ ...VALID_CONFIG, ...MAIL_CONFIG });

    expect(result).toMatchObject({ [ENV_KEYS.MAIL_PORT]: 465, [ENV_KEYS.MAIL_SECURE]: true });
  });

  it('should refuse a mail secure flag that is not true or false', () => {
    expect(() =>
      validateEnv({ ...VALID_CONFIG, ...MAIL_CONFIG, [ENV_KEYS.MAIL_SECURE]: 'yes' }),
    ).toThrow(ENV_KEYS.MAIL_SECURE);
  });

  it('should refuse to start when NODE_ENV is missing', () => {
    const config = Object.fromEntries(
      Object.entries(VALID_CONFIG).filter(([key]) => key !== ENV_KEYS.NODE_ENV),
    );

    expect(() => validateEnv(config)).toThrow(ENV_KEYS.NODE_ENV);
  });

  it('should refuse to start when NODE_ENV is not a known environment', () => {
    expect(() => validateEnv({ ...VALID_CONFIG, [ENV_KEYS.NODE_ENV]: 'staging' })).toThrow(
      ENV_KEYS.NODE_ENV,
    );
  });

  it('should refuse to start in production when OTP_HMAC_SECRET is missing', () => {
    expect(() => validateEnv(without(PROD_STORAGE_AND_URLS, ENV_KEYS.OTP_HMAC_SECRET))).toThrow(
      ENV_KEYS.OTP_HMAC_SECRET,
    );
  });

  it.each(['short-secret', ' '.repeat(40)])(
    'should refuse to start in production when OTP_HMAC_SECRET is invalid (%j)',
    (secret) => {
      expect(() =>
        validateEnv({ ...PROD_STORAGE_AND_URLS, [ENV_KEYS.OTP_HMAC_SECRET]: secret }),
      ).toThrow(ENV_KEYS.OTP_HMAC_SECRET);
    },
  );

  it('should refuse to start when JWT_ACCESS_SECRET is only whitespace', () => {
    expect(() =>
      validateEnv({ ...VALID_CONFIG, [ENV_KEYS.JWT_ACCESS_SECRET]: ' '.repeat(40) }),
    ).toThrow(ENV_KEYS.JWT_ACCESS_SECRET);
  });

  it.each([ENV_KEYS.APP_URL, ENV_KEYS.GOOGLE_CALLBACK_URL, ENV_KEYS.YANDEX_CALLBACK_URL])(
    'should accept local http URLs for %s and reject unsupported protocols',
    (key) => {
      expect(() =>
        validateEnv({ ...PROD_STORAGE_AND_URLS, [key]: 'http://localhost:5173/callback' }),
      ).not.toThrow();
      expect(() =>
        validateEnv({ ...PROD_STORAGE_AND_URLS, [key]: 'ftp://example.com/callback' }),
      ).toThrow(key);
    },
  );

  it('should reject invalid OSRM_URL', () => {
    expect(() => validateEnv({ ...VALID_CONFIG, [ENV_KEYS.OSRM_URL]: 'not-a-url' })).toThrow(
      ENV_KEYS.OSRM_URL,
    );
  });

  it('should parse TRUST_PROXY as false by default and boolean when supplied', () => {
    expect(validateEnv(VALID_CONFIG)[ENV_KEYS.TRUST_PROXY]).toBe(false);
    expect(
      validateEnv({ ...VALID_CONFIG, [ENV_KEYS.TRUST_PROXY]: 'false' })[ENV_KEYS.TRUST_PROXY],
    ).toBe(false);
    expect(
      validateEnv({ ...VALID_CONFIG, [ENV_KEYS.TRUST_PROXY]: 'true' })[ENV_KEYS.TRUST_PROXY],
    ).toBe(true);
    expect(() => validateEnv({ ...VALID_CONFIG, [ENV_KEYS.TRUST_PROXY]: 'yes' })).toThrow(
      ENV_KEYS.TRUST_PROXY,
    );
  });
});
