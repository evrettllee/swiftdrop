export const LIST_PAGE_SIZES = [20, 50, 100] as const;

export type ListPageSize = (typeof LIST_PAGE_SIZES)[number];

export const DEFAULT_LIST_PAGE_SIZE: ListPageSize = 20;

const INTEGER_STRING = /^\d+$/;

export function parseListPageSize(value: unknown): ListPageSize | null {
  const numeric =
    typeof value === 'string' && INTEGER_STRING.test(value.trim()) ? Number(value.trim()) : value;

  return LIST_PAGE_SIZES.find((size) => size === numeric) ?? null;
}

export const LIST_COLLECTION = {
  CLIENT_ORDERS: 'client-orders',
  SUPPORT_TICKETS: 'support-tickets',
  NOTIFICATIONS: 'notifications',
  COURIER_HISTORY: 'courier-history',
  COURIER_REVIEWS: 'courier-reviews',
  MANAGER_ORDERS: 'manager-orders',
  MANAGER_COURIERS: 'manager-couriers',
  MANAGER_SUPPORT: 'manager-support',
  MANAGER_ZONES: 'manager-zones',
  MANAGER_ANALYTICS_ZONES: 'manager-analytics-zones',
  MANAGER_ANALYTICS_COURIERS: 'manager-analytics-couriers',
  ADMIN_USERS: 'admin-users',
  ADMIN_TARIFFS: 'admin-tariffs',
  ADMIN_ANALYTICS_ZONES: 'admin-analytics-zones',
  ADMIN_ANALYTICS_FAILURES: 'admin-analytics-failures',
} as const;

export type ListCollection = (typeof LIST_COLLECTION)[keyof typeof LIST_COLLECTION];
