export const SORT_KEY = {
  CREATED_AT: 'createdAt',
  CLIENT: 'client',
  ROUTE: 'route',
  COURIER: 'courier',
  STATUS: 'status',
  PRICE: 'price',
  STATUS_CHANGED_AT: 'statusChangedAt',
} as const;

export type SortableKey = (typeof SORT_KEY)[keyof typeof SORT_KEY];
