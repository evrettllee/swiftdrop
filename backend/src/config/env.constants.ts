// The one .env of the repository lies next to the backend folder.
export const ENV_FILE_PATH = '../.env';

export const ENV_KEYS = {
  NODE_ENV: 'NODE_ENV',
  PORT: 'PORT',
  APP_URL: 'APP_URL',
  TRUST_PROXY: 'TRUST_PROXY',
  DATABASE_URL: 'DATABASE_URL',
  OSRM_URL: 'OSRM_URL',
  JWT_ACCESS_SECRET: 'JWT_ACCESS_SECRET',
  OTP_HMAC_SECRET: 'OTP_HMAC_SECRET',
  GOOGLE_CLIENT_ID: 'GOOGLE_CLIENT_ID',
  GOOGLE_CLIENT_SECRET: 'GOOGLE_CLIENT_SECRET',
  GOOGLE_CALLBACK_URL: 'GOOGLE_CALLBACK_URL',
  YANDEX_CLIENT_ID: 'YANDEX_CLIENT_ID',
  YANDEX_CLIENT_SECRET: 'YANDEX_CLIENT_SECRET',
  YANDEX_CALLBACK_URL: 'YANDEX_CALLBACK_URL',
  STRIPE_SECRET_KEY: 'STRIPE_SECRET_KEY',
  STRIPE_WEBHOOK_SECRET: 'STRIPE_WEBHOOK_SECRET',
  MAIL_HOST: 'MAIL_HOST',
  MAIL_PORT: 'MAIL_PORT',
  MAIL_SECURE: 'MAIL_SECURE',
  MAIL_USER: 'MAIL_USER',
  MAIL_PASSWORD: 'MAIL_PASSWORD',
  MAIL_FROM: 'MAIL_FROM',
  S3_ENDPOINT: 'S3_ENDPOINT',
  S3_REGION: 'S3_REGION',
  S3_BUCKET: 'S3_BUCKET',
  S3_ACCESS_KEY: 'S3_ACCESS_KEY',
  S3_SECRET_KEY: 'S3_SECRET_KEY',
  S3_FORCE_PATH_STYLE: 'S3_FORCE_PATH_STYLE',
  S3_TIMEOUT_MS: 'S3_TIMEOUT_MS',
  S3_SIGNED_URL_TTL_SECONDS: 'S3_SIGNED_URL_TTL_SECONDS',
} as const;

export const NODE_ENV_PRODUCTION = 'production';
// Required, so production cannot start without it and lose the Secure flag of the session cookies.
export const NODE_ENV_VALUES = ['development', 'test', NODE_ENV_PRODUCTION] as const;

export const DEFAULT_PORT = '8080';
export const PORT_MIN = 1;
export const PORT_MAX = 65535;

export const MIN_REQUIRED_LENGTH = 1;
export const JWT_SECRET_MIN_LENGTH = 32;
export const OTP_HMAC_SECRET_MIN_LENGTH = 32;

// Secret keys of Stripe start with sk_, webhook signing secrets with whsec_.
// A publishable key (pk_) pasted by mistake is caught at startup.
export const STRIPE_SECRET_KEY_PREFIX = 'sk_';
export const STRIPE_WEBHOOK_SECRET_PREFIX = 'whsec_';

export const MAIL_SECURE_TRUE = 'true';
export const MAIL_SECURE_VALUES = [MAIL_SECURE_TRUE, 'false'] as const;

export const TRUST_PROXY_TRUE = 'true';
export const TRUST_PROXY_VALUES = [TRUST_PROXY_TRUE, 'false'] as const;

export const HTTP_PROTOCOL = 'http:';
export const HTTPS_PROTOCOL = 'https:';
export const ALLOWED_PUBLIC_PROTOCOLS: readonly string[] = [HTTP_PROTOCOL, HTTPS_PROTOCOL];

export const S3_BOOLEAN_TRUE = 'true';
export const S3_BOOLEAN_VALUES = [S3_BOOLEAN_TRUE, 'false'] as const;
export const S3_DEFAULT_FORCE_PATH_STYLE = true;
export const S3_DEFAULT_TIMEOUT_MS = 10_000;
export const S3_TIMEOUT_MIN_MS = 1_000;
export const S3_TIMEOUT_MAX_MS = 60_000;
export const S3_DEFAULT_SIGNED_URL_TTL_SECONDS = 60;
export const S3_SIGNED_URL_TTL_MIN_SECONDS = 1;
export const S3_SIGNED_URL_TTL_MAX_SECONDS = 300;
export const S3_HTTP_PROTOCOL = HTTP_PROTOCOL;
export const S3_HTTPS_PROTOCOL = HTTPS_PROTOCOL;
export const S3_BUCKET_NAME_PATTERN = /^[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]$/;
export const S3_DISALLOWED_BUCKET_DOTS = '..';
export const S3_KNOWN_DEV_CREDENTIALS = ['swiftdrop', 'swiftdrop123'] as const;
