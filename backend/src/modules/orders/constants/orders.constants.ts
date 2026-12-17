import { PERSON_FIELD_LENGTH } from '@/common/constants/field-lengths.constants';
import {
  ADDRESS_TEXT_MIN_LENGTH,
  ADDRESS_VALIDATION_MESSAGES,
} from '@/common/schemas/address-fields.schema';
import {
  CANCELLABLE_STATUSES as SHARED_CANCELLABLE_STATUSES,
  ORDER_FINISHED_STATUSES,
  ORDER_ID_INVALID_MESSAGE,
  ORDER_NOT_FOUND_MESSAGE,
  PAYMENT_DEADLINE_MINUTES,
} from '@/common/constants/orders.constants';
import {
  NAME_ALLOWED_CHARACTERS,
  NAME_MIN_LENGTH,
} from '@/common/constants/person-validation.constants';
import {
  LIST_FIRST_PAGE,
  LIST_LIMIT_MAX,
  LIST_VALIDATION_MESSAGES,
} from '@/common/constants/list.constants';
import { MS_PER_MINUTE, MS_PER_SECOND } from '@/common/constants/time.constants';
import { buildThrottleOverride } from '@/common/utils/throttle';
import { ORDER_STATUS } from '@/common/enums/order-status.enum';
import type { OrderStatus } from '@/common/enums/order-status.enum';
import { CronExpression } from '@nestjs/schedule';

// Routes
export const ORDER_ID_ROUTE_PARAM = ':orderId';

export const ORDERS_ROUTES = {
  BASE: 'orders',
  BY_ID: ORDER_ID_ROUTE_PARAM,
  CANCEL: `${ORDER_ID_ROUTE_PARAM}/cancel`,
} as const;

export const ORDER_CREATE_THROTTLE_LIMIT = 30;
export const ORDER_CREATE_THROTTLE_TTL_MS = MS_PER_MINUTE;
export const ORDER_CREATE_THROTTLE = buildThrottleOverride(
  ORDER_CREATE_THROTTLE_LIMIT,
  ORDER_CREATE_THROTTLE_TTL_MS,
);

// Statuses
// The client may cancel an order until the courier picks the parcel up.
export const CANCELLABLE_STATUSES: readonly OrderStatus[] = SHARED_CANCELLABLE_STATUSES;

// Orders that are not finished yet: the "Active" tab of the list.
export const ACTIVE_STATUSES: readonly OrderStatus[] = [
  ...CANCELLABLE_STATUSES,
  ORDER_STATUS.PICKED_UP,
  ORDER_STATUS.IN_TRANSIT,
];

// Finished orders: the "Finished" tab of the list; only these can be repeated.
export const FINISHED_STATUSES: readonly OrderStatus[] = ORDER_FINISHED_STATUSES;

export const ORDER_CANCELLED_BY = {
  CLIENT: 'client',
  SYSTEM: 'system',
  STAFF: 'staff',
} as const;

// List
export const ORDER_STATUS_GROUP = {
  ACTIVE: 'active',
  FINISHED: 'finished',
  CANCELLED: 'cancelled',
} as const;

export const ORDER_STATUS_GROUP_VALUES = [
  ORDER_STATUS_GROUP.ACTIVE,
  ORDER_STATUS_GROUP.FINISHED,
  ORDER_STATUS_GROUP.CANCELLED,
] as const;

export const ORDER_STATUS_GROUP_STATUSES: Record<
  (typeof ORDER_STATUS_GROUP_VALUES)[number],
  readonly OrderStatus[]
> = {
  active: ACTIVE_STATUSES,
  finished: [ORDER_STATUS.DELIVERED],
  cancelled: [ORDER_STATUS.CANCELLED, ORDER_STATUS.REJECTED],
};

export const ORDERS_FIRST_PAGE = LIST_FIRST_PAGE;
export const ORDERS_PAGE_SIZE_DEFAULT = 20;
export const ORDERS_PAGE_SIZE_MAX = LIST_LIMIT_MAX;

export const ORDERS_SORT_KEY = {
  CREATED_AT: 'createdAt',
  PRICE: 'price',
} as const;

export const ORDER_NUMBER_SEARCH = /^\d+$/;
export const ORDER_ADDRESS_SEARCH_SEPARATORS = /[\s,]+/g;
export const ORDER_ADDRESS_SEARCH_JOINER = ' ';
export const ORDER_SEARCH_ADDRESS_ALIAS = 'search_address';

// Payment
// An unpaid order is cancelled after this time (a Stripe Checkout Session lives 30 minutes at least).
export const UNPAID_ORDER_TTL_MINUTES = PAYMENT_DEADLINE_MINUTES;
export const UNPAID_ORDER_TTL_MS = UNPAID_ORDER_TTL_MINUTES * MS_PER_MINUTE;
export const UNPAID_ORDERS_CRON = CronExpression.EVERY_MINUTE;
export const UNPAID_ORDERS_BATCH_SIZE = 50;

export const PAID_ORDER_EXPIRATION_INTERVAL_MS = 30 * MS_PER_SECOND;
export const PAID_ORDER_EXPIRATION_BATCH_SIZE = 50;
export const PAID_ORDER_EXPIRABLE_STATUSES: readonly OrderStatus[] = [
  ORDER_STATUS.CONFIRMED,
  ORDER_STATUS.AWAITING_MANUAL_ASSIGNMENT,
];

// Table aliases: an order joins the addresses table twice, for the pickup and the delivery.
export const ORDER_ADDRESS_ALIAS = {
  PICKUP: 'pickup_address',
  DELIVERY: 'delivery_address',
} as const;

// Address limits: the upper ones are the column lengths in ADDRESS_FIELD_LENGTH.
export const REQUIRED_TEXT_MIN_LENGTH = ADDRESS_TEXT_MIN_LENGTH;

export const ORDERS_VALIDATION_MESSAGES = {
  CITY_REQUIRED: ADDRESS_VALIDATION_MESSAGES.CITY_REQUIRED,
  CITY_TOO_LONG: ADDRESS_VALIDATION_MESSAGES.CITY_TOO_LONG,
  STREET_REQUIRED: ADDRESS_VALIDATION_MESSAGES.STREET_REQUIRED,
  STREET_TOO_LONG: ADDRESS_VALIDATION_MESSAGES.STREET_TOO_LONG,
  HOUSE_REQUIRED: ADDRESS_VALIDATION_MESSAGES.HOUSE_REQUIRED,
  HOUSE_TOO_LONG: ADDRESS_VALIDATION_MESSAGES.HOUSE_TOO_LONG,
  APARTMENT_TOO_LONG: ADDRESS_VALIDATION_MESSAGES.APARTMENT_TOO_LONG,
  RECIPIENT_NAME_TOO_SHORT: `Имя получателя должно содержать минимум ${NAME_MIN_LENGTH} символа`,
  RECIPIENT_NAME_TOO_LONG: `Имя получателя должно содержать не больше ${PERSON_FIELD_LENGTH.NAME} символов`,
  RECIPIENT_NAME_INVALID: `Имя получателя может содержать ${NAME_ALLOWED_CHARACTERS}`,
  PAGE_INVALID: LIST_VALIDATION_MESSAGES.PAGE_INVALID,
  LIMIT_INVALID: LIST_VALIDATION_MESSAGES.LIMIT_INVALID,
  ORDER_ID_INVALID: ORDER_ID_INVALID_MESSAGE,
} as const;

// Errors
export const ORDERS_ERROR_MESSAGES = {
  NOT_FOUND: ORDER_NOT_FOUND_MESSAGE,
  CANNOT_CANCEL: 'Заказ уже нельзя отменить: курьер забрал посылку',
  CREATE_FAILED: 'Не удалось оформить заказ',
  ALREADY_FINISHED: 'Заказ уже завершён или отменён',
  // The order row is held by another operation (a payment being started or settled).
  BUSY: 'Заказ сейчас обрабатывается. Попробуйте ещё раз через минуту',
} as const;
