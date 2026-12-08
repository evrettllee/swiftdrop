import { ROLE } from '@/common/enums/role.enum';
import { VEHICLE_TYPE_VALUES } from '@/common/enums/vehicle-type.enum';

const USERS_SEGMENT = 'users';

export const ADMIN_ROUTES = {
  BASE: 'admin',
  USERS: USERS_SEGMENT,
  USERS_COUNTS: `${USERS_SEGMENT}/counts`,
  USER: `${USERS_SEGMENT}/:userId`,
  USER_AVATAR: `${USERS_SEGMENT}/:userId/avatar`,
} as const;

export const USER_ID_PARAM = 'userId';

export const MANAGED_ROLES = [ROLE.CLIENT, ROLE.COURIER, ROLE.MANAGER] as const;

export const USER_STATUS = {
  ACTIVE: 'active',
  BLOCKED: 'blocked',
  INVITED: 'invited',
  DELETED: 'deleted',
} as const;

export const USER_STATUS_VALUES = [
  USER_STATUS.ACTIVE,
  USER_STATUS.BLOCKED,
  USER_STATUS.INVITED,
  USER_STATUS.DELETED,
] as const;

export const DEFAULT_USER_STATUSES = [
  USER_STATUS.ACTIVE,
  USER_STATUS.BLOCKED,
  USER_STATUS.INVITED,
] as const;

export const ADMIN_USER_SORT = {
  NEWEST: 'newest',
  OLDEST: 'oldest',
  NAME: 'name',
  NAME_DESC: 'name_desc',
  PHONE: 'phone',
  PHONE_DESC: 'phone_desc',
  VEHICLE: 'vehicle',
  VEHICLE_DESC: 'vehicle_desc',
  ORDERS: 'orders',
  ORDERS_DESC: 'orders_desc',
  STATUS: 'status',
  STATUS_DESC: 'status_desc',
} as const;

export const ADMIN_USER_SORT_VALUES = [
  ADMIN_USER_SORT.NEWEST,
  ADMIN_USER_SORT.OLDEST,
  ADMIN_USER_SORT.NAME,
  ADMIN_USER_SORT.NAME_DESC,
  ADMIN_USER_SORT.PHONE,
  ADMIN_USER_SORT.PHONE_DESC,
  ADMIN_USER_SORT.VEHICLE,
  ADMIN_USER_SORT.VEHICLE_DESC,
  ADMIN_USER_SORT.ORDERS,
  ADMIN_USER_SORT.ORDERS_DESC,
  ADMIN_USER_SORT.STATUS,
  ADMIN_USER_SORT.STATUS_DESC,
] as const;

export const ADMIN_USER_SORT_KEY = {
  CREATED_AT: 'createdAt',
  NAME: 'name',
  PHONE: 'phone',
  VEHICLE: 'vehicle',
  ORDERS: 'orders',
  STATUS: 'status',
} as const;

export const VEHICLE_FILTER_NONE = 'none';

export const ADMIN_VEHICLE_FILTER_VALUES = [...VEHICLE_TYPE_VALUES, VEHICLE_FILTER_NONE] as const;

export const ADMIN_USERS_PAGE_SIZE_DEFAULT = 20;
export const PHONE_SEARCH_MIN_DIGITS = 7;
export const ADMIN_RECENT_ORDERS_LIMIT = 5;
export const ADMIN_HISTORY_LIMIT = 20;

export const USER_NOT_FOUND_MESSAGE = 'Пользователь не найден';

export const ADMIN_USERS_VALIDATION_MESSAGES = {
  ROLE_INVALID: 'Укажите роль: client, courier или manager',
  STATUS_INVALID: 'Неизвестный статус пользователя',
  SORT_INVALID: 'Сортировка: newest, oldest или name',
  USER_ID_INVALID: 'Некорректный номер пользователя',
  VEHICLE_COURIERS_ONLY: 'Фильтр по транспорту только для курьеров',
} as const;
