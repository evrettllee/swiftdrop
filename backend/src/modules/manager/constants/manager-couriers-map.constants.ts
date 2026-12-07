export const MANAGER_COURIERS_ROUTES = {
  BASE: 'manager/couriers',
  MAP: 'map',
  LOOKUP: 'lookup',
  AVATAR: ':courierId/avatar',
} as const;

export const MANAGER_COURIER_VALIDATION_MESSAGES = {
  COURIER_ID_INVALID: 'Некорректный номер курьера',
} as const;

export const MANAGER_COURIER_NOT_FOUND_MESSAGE = 'Курьер или аватар не найден';

export const COURIERS_MAP_LIMIT = 500;
export const MANAGER_COURIERS_PAGE_SIZE_DEFAULT = 20;

export const MANAGER_COURIER_SORT_KEY = {
  STATUS: 'status',
  NAME: 'name',
  PHONE: 'phone',
  VEHICLE: 'vehicle',
  RATING: 'rating',
  ACTIVE_ORDER: 'activeOrder',
  ACTIVITY: 'activity',
} as const;

export const MANAGER_COURIER_SORT_KEY_VALUES = [
  MANAGER_COURIER_SORT_KEY.STATUS,
  MANAGER_COURIER_SORT_KEY.NAME,
  MANAGER_COURIER_SORT_KEY.PHONE,
  MANAGER_COURIER_SORT_KEY.VEHICLE,
  MANAGER_COURIER_SORT_KEY.RATING,
  MANAGER_COURIER_SORT_KEY.ACTIVE_ORDER,
  MANAGER_COURIER_SORT_KEY.ACTIVITY,
] as const;

export type ManagerCourierSortKey = (typeof MANAGER_COURIER_SORT_KEY_VALUES)[number];

export const COURIER_MAP_STATE = {
  FREE: 'free',
  ON_ORDER: 'on_order',
  OFFER: 'offer',
  NO_SIGNAL: 'no_signal',
} as const;

export const COURIER_MAP_STATE_VALUES = [
  COURIER_MAP_STATE.FREE,
  COURIER_MAP_STATE.ON_ORDER,
  COURIER_MAP_STATE.OFFER,
  COURIER_MAP_STATE.NO_SIGNAL,
] as const;

export type CourierMapState = (typeof COURIER_MAP_STATE_VALUES)[number];
