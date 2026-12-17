import { ORDER_STATUS, type OrderStatus } from '@/shared/api';
import { APP_LOCALE } from '@/shared/config';
import { HEADER_SORT_DIRECTION, type HeaderSortValue } from '@/shared/ui/table';
import type { RecentOrder } from '../api/admin-user-card';
import { USER_CARD_TEXTS as TEXTS } from '../config/texts';

export const USER_ORDER_SORT_KEY = {
  ORDER: 'order',
  ROUTE: 'route',
  PRICE: 'price',
  STATUS: 'status',
} as const;

export type UserOrderSortKey = (typeof USER_ORDER_SORT_KEY)[keyof typeof USER_ORDER_SORT_KEY];
export type UserOrderSort = HeaderSortValue<UserOrderSortKey>;

export const DEFAULT_USER_ORDER_SORT: UserOrderSort = `${USER_ORDER_SORT_KEY.ORDER}:${HEADER_SORT_DIRECTION.DESC}`;

const ORDER_STATUS_RANK: Record<OrderStatus, number> = {
  [ORDER_STATUS.AWAITING_MANUAL_ASSIGNMENT]: 0,
  [ORDER_STATUS.AWAITING_CONFIRMATION]: 1,
  [ORDER_STATUS.PENDING]: 2,
  [ORDER_STATUS.CONFIRMED]: 3,
  [ORDER_STATUS.COURIER_ASSIGNED]: 4,
  [ORDER_STATUS.PICKED_UP]: 5,
  [ORDER_STATUS.IN_TRANSIT]: 6,
  [ORDER_STATUS.DELIVERED]: 7,
  [ORDER_STATUS.CANCELLED]: 8,
  [ORDER_STATUS.REJECTED]: 9,
};

const collator = new Intl.Collator(APP_LOCALE);

export function userOrderSortOptions(
  hasPrice: boolean,
): readonly { value: UserOrderSort; label: string }[] {
  const options: { value: UserOrderSort; label: string }[] = [
    {
      value: `${USER_ORDER_SORT_KEY.ORDER}:${HEADER_SORT_DIRECTION.DESC}`,
      label: TEXTS.SORT_NEWEST,
    },
    {
      value: `${USER_ORDER_SORT_KEY.ORDER}:${HEADER_SORT_DIRECTION.ASC}`,
      label: TEXTS.SORT_OLDEST,
    },
    {
      value: `${USER_ORDER_SORT_KEY.ROUTE}:${HEADER_SORT_DIRECTION.ASC}`,
      label: TEXTS.SORT_ROUTE_ASC,
    },
    {
      value: `${USER_ORDER_SORT_KEY.ROUTE}:${HEADER_SORT_DIRECTION.DESC}`,
      label: TEXTS.SORT_ROUTE_DESC,
    },
  ];

  if (hasPrice) {
    options.push(
      {
        value: `${USER_ORDER_SORT_KEY.PRICE}:${HEADER_SORT_DIRECTION.DESC}`,
        label: TEXTS.SORT_PRICE_DESC,
      },
      {
        value: `${USER_ORDER_SORT_KEY.PRICE}:${HEADER_SORT_DIRECTION.ASC}`,
        label: TEXTS.SORT_PRICE_ASC,
      },
    );
  }

  options.push(
    {
      value: `${USER_ORDER_SORT_KEY.STATUS}:${HEADER_SORT_DIRECTION.ASC}`,
      label: TEXTS.SORT_STATUS_ASC,
    },
    {
      value: `${USER_ORDER_SORT_KEY.STATUS}:${HEADER_SORT_DIRECTION.DESC}`,
      label: TEXTS.SORT_STATUS_DESC,
    },
  );

  return options;
}

function parseOrderSort(sort: UserOrderSort) {
  const [rawKey, rawDirection] = sort.split(':');
  const key =
    Object.values(USER_ORDER_SORT_KEY).find((candidate) => candidate === rawKey) ??
    USER_ORDER_SORT_KEY.ORDER;
  const direction =
    rawDirection === HEADER_SORT_DIRECTION.ASC
      ? HEADER_SORT_DIRECTION.ASC
      : HEADER_SORT_DIRECTION.DESC;

  return { key, direction };
}

function comparePrice(left: number | null, right: number | null, sign: number): number {
  if (left === null && right === null) {
    return 0;
  }

  if (left === null || right === null) {
    return left === null ? 1 : -1;
  }

  return (left - right) * sign;
}

function compareOrderField(
  left: RecentOrder,
  right: RecentOrder,
  key: UserOrderSortKey,
  sign: number,
): number {
  switch (key) {
    case USER_ORDER_SORT_KEY.ORDER:
      return (left.createdAt.getTime() - right.createdAt.getTime()) * sign;
    case USER_ORDER_SORT_KEY.ROUTE:
      return collator.compare(`${left.from} ${left.to}`, `${right.from} ${right.to}`) * sign;
    case USER_ORDER_SORT_KEY.PRICE:
      return comparePrice(left.price, right.price, sign);
    case USER_ORDER_SORT_KEY.STATUS:
      return (ORDER_STATUS_RANK[left.status] - ORDER_STATUS_RANK[right.status]) * sign;
  }
}

export function sortRecentOrders(
  orders: readonly RecentOrder[],
  sort: UserOrderSort,
): RecentOrder[] {
  const parsed = parseOrderSort(sort);
  const sign = parsed.direction === HEADER_SORT_DIRECTION.ASC ? 1 : -1;

  return [...orders].sort(
    (left, right) =>
      compareOrderField(left, right, parsed.key, sign) || right.orderId - left.orderId,
  );
}
