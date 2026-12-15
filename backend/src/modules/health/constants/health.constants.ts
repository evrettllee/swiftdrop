import { MS_PER_SECOND } from '@/common/constants/time.constants';

export const HEALTH_ROUTES = {
  BASE: '',
  LIVE: 'health',
  READY: 'ready',
} as const;

export const HEALTH_CHECK_TIMEOUT_MS = 3 * MS_PER_SECOND;

export const HEALTH_STATUS = {
  OK: 'ok',
  ERROR: 'error',
} as const;

export const HEALTH_CHECK_STATE = {
  UP: 'up',
  DOWN: 'down',
  SKIPPED: 'skipped',
} as const;

export const HEALTH_MESSAGES = {
  READINESS_TIMEOUT: 'Readiness check timed out',
  DB_CHECK_FAILED: 'Database readiness check failed',
  STORAGE_CHECK_FAILED: 'Storage readiness check failed',
} as const;
