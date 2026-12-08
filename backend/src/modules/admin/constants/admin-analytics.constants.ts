import { SORT_DIRECTION } from '@/common/constants/list.constants';
import { MS_PER_MINUTE } from '@/common/constants/time.constants';
import type { UserThrottleOptions } from '@/common/guards/user-throttle.guard';

export const ADMIN_ANALYTICS_ROUTES = {
  BASE: 'admin/analytics',
  BUSINESS: 'business',
  DELIVERY: 'delivery',
  USERS: 'users',
  SUPPORT: 'support',
  SERVICE: 'service',
  SERVICE_FAILURES: 'service/failures',
} as const;

export const SERVICE_FAILURES_PAGE_SIZE_DEFAULT = 20;

export const SERVICE_FAILURE_SORT_KEYS = ['lastAt', 'service', 'code', 'repeats'] as const;

export type ServiceFailureSortKey = (typeof SERVICE_FAILURE_SORT_KEYS)[number];

export const SERVICE_FAILURE_DEFAULT_SORT = {
  key: 'lastAt',
  direction: SORT_DIRECTION.DESC,
} as const;

export const ADMIN_ANALYTICS_THROTTLE: UserThrottleOptions = {
  key: 'admin-analytics',
  limit: 30,
  ttlMs: MS_PER_MINUTE,
  message: 'Слишком много запросов аналитики. Подождите минуту',
};
