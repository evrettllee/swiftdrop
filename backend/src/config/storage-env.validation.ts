import {
  ENV_KEYS,
  NODE_ENV_PRODUCTION,
  S3_BOOLEAN_TRUE,
  S3_BOOLEAN_VALUES,
  S3_BUCKET_NAME_PATTERN,
  S3_DEFAULT_FORCE_PATH_STYLE,
  S3_DEFAULT_SIGNED_URL_TTL_SECONDS,
  S3_DEFAULT_TIMEOUT_MS,
  S3_DISALLOWED_BUCKET_DOTS,
  S3_HTTPS_PROTOCOL,
  S3_HTTP_PROTOCOL,
  S3_KNOWN_DEV_CREDENTIALS,
  S3_SIGNED_URL_TTL_MAX_SECONDS,
  S3_SIGNED_URL_TTL_MIN_SECONDS,
  S3_TIMEOUT_MAX_MS,
  S3_TIMEOUT_MIN_MS,
} from './env.constants';

const ALL_S3_KEYS = [
  ENV_KEYS.S3_ENDPOINT,
  ENV_KEYS.S3_REGION,
  ENV_KEYS.S3_BUCKET,
  ENV_KEYS.S3_ACCESS_KEY,
  ENV_KEYS.S3_SECRET_KEY,
  ENV_KEYS.S3_FORCE_PATH_STYLE,
  ENV_KEYS.S3_TIMEOUT_MS,
  ENV_KEYS.S3_SIGNED_URL_TTL_SECONDS,
] as const;

function hasSuppliedValue(value: unknown): boolean {
  return typeof value === 'string'
    ? value.trim().length > 0
    : typeof value === 'number' || typeof value === 'boolean';
}

function requireTrimmedString(config: Record<string, unknown>, name: string): string {
  const value = config[name];

  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new Error(`${name} is required and must be a non-empty string`);
  }

  return value.trim();
}

function validateEndpoint(config: Record<string, unknown>, isProduction: boolean): string {
  const endpoint = requireTrimmedString(config, ENV_KEYS.S3_ENDPOINT);

  if (!URL.canParse(endpoint)) {
    throw new Error(`${ENV_KEYS.S3_ENDPOINT} must be a valid URL`);
  }

  const parsed = new URL(endpoint);
  const allowedProtocols = isProduction
    ? [S3_HTTPS_PROTOCOL]
    : [S3_HTTP_PROTOCOL, S3_HTTPS_PROTOCOL];

  if (!allowedProtocols.includes(parsed.protocol)) {
    throw new Error(`${ENV_KEYS.S3_ENDPOINT} must use ${allowedProtocols.join(' or ')} protocol`);
  }

  return endpoint;
}

function validateBucket(config: Record<string, unknown>): string {
  const bucket = requireTrimmedString(config, ENV_KEYS.S3_BUCKET);

  if (!S3_BUCKET_NAME_PATTERN.test(bucket) || bucket.includes(S3_DISALLOWED_BUCKET_DOTS)) {
    throw new Error(`${ENV_KEYS.S3_BUCKET} must be a valid lowercase S3 bucket name`);
  }

  return bucket;
}

function validateCredential(
  config: Record<string, unknown>,
  name: string,
  isProduction: boolean,
): string {
  const value = requireTrimmedString(config, name);
  const disallowedCredentials: readonly string[] = S3_KNOWN_DEV_CREDENTIALS;

  if (isProduction && disallowedCredentials.includes(value.toLowerCase())) {
    throw new Error(`${name} must not use known development credentials in production`);
  }

  return value;
}

function parseBooleanOption(
  config: Record<string, unknown>,
  name: string,
  fallback: boolean,
): boolean {
  const raw = config[name];

  if (!hasSuppliedValue(raw)) {
    return fallback;
  }

  if (typeof raw === 'boolean') {
    return raw;
  }

  const allowedBooleans: readonly string[] = S3_BOOLEAN_VALUES;

  if (typeof raw === 'string' && allowedBooleans.includes(raw.trim())) {
    return raw.trim() === S3_BOOLEAN_TRUE;
  }

  throw new Error(`${name} must be one of: ${S3_BOOLEAN_VALUES.join(', ')}`);
}

function parseBoundedIntOption(
  config: Record<string, unknown>,
  name: string,
  min: number,
  max: number,
  fallback: number,
): number {
  const raw = config[name];

  if (!hasSuppliedValue(raw)) {
    return fallback;
  }

  const parsed = Number(raw);

  if (!Number.isInteger(parsed) || parsed < min || parsed > max) {
    throw new Error(`${name} must be an integer between ${min} and ${max}`);
  }

  return parsed;
}

export function validateStorage(
  config: Record<string, unknown>,
  nodeEnv: string,
): Record<string, unknown> {
  const isProduction = nodeEnv === NODE_ENV_PRODUCTION;
  const anySupplied = ALL_S3_KEYS.some((key) => hasSuppliedValue(config[key]));

  if (!isProduction && !anySupplied) {
    return {};
  }

  return {
    [ENV_KEYS.S3_ENDPOINT]: validateEndpoint(config, isProduction),
    [ENV_KEYS.S3_REGION]: requireTrimmedString(config, ENV_KEYS.S3_REGION),
    [ENV_KEYS.S3_BUCKET]: validateBucket(config),
    [ENV_KEYS.S3_ACCESS_KEY]: validateCredential(config, ENV_KEYS.S3_ACCESS_KEY, isProduction),
    [ENV_KEYS.S3_SECRET_KEY]: validateCredential(config, ENV_KEYS.S3_SECRET_KEY, isProduction),
    [ENV_KEYS.S3_FORCE_PATH_STYLE]: parseBooleanOption(
      config,
      ENV_KEYS.S3_FORCE_PATH_STYLE,
      S3_DEFAULT_FORCE_PATH_STYLE,
    ),
    [ENV_KEYS.S3_TIMEOUT_MS]: parseBoundedIntOption(
      config,
      ENV_KEYS.S3_TIMEOUT_MS,
      S3_TIMEOUT_MIN_MS,
      S3_TIMEOUT_MAX_MS,
      S3_DEFAULT_TIMEOUT_MS,
    ),
    [ENV_KEYS.S3_SIGNED_URL_TTL_SECONDS]: parseBoundedIntOption(
      config,
      ENV_KEYS.S3_SIGNED_URL_TTL_SECONDS,
      S3_SIGNED_URL_TTL_MIN_SECONDS,
      S3_SIGNED_URL_TTL_MAX_SECONDS,
      S3_DEFAULT_SIGNED_URL_TTL_SECONDS,
    ),
  };
}
