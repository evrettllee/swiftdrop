import { MS_PER_MINUTE } from './time.constants';

// Application
export const GLOBAL_PREFIX = 'api';
// What ExecutionContext.getType() returns for an HTTP request.
export const HTTP_CONTEXT_TYPE = 'http';

// Throttling
// The name that @nestjs/throttler gives to a throttler registered without one.
export const DEFAULT_THROTTLER_NAME = 'default';
export const JSON_BODY_LIMIT = '100kb';
export const DEFAULT_THROTTLE_LIMIT = 100;
export const DEFAULT_THROTTLE_TTL_MS = MS_PER_MINUTE;
export const THROTTLE_ERROR_MESSAGE = 'Слишком много запросов, попробуйте позже';

// Errors
// The answer to an unexpected failure: the details go to the log only.
export const INTERNAL_ERROR_MESSAGE = 'Внутренняя ошибка сервера. Попробуйте позже';

// Validation
export const VALIDATION_ERROR_MESSAGE = 'Ошибка валидации';
export const ISSUE_PATH_SEPARATOR = '.';

export const X_POWERED_BY_SETTING = 'x-powered-by';
export const TRUST_PROXY_SETTING = 'trust proxy';
export const TRUSTED_PROXY_RANGES: readonly string[] = ['loopback', 'uniquelocal'];

export const SECURITY_RESPONSE_HEADERS: ReadonlyArray<readonly [string, string]> = [
  ['X-Content-Type-Options', 'nosniff'],
  ['X-Frame-Options', 'DENY'],
  ['Referrer-Policy', 'no-referrer'],
];
