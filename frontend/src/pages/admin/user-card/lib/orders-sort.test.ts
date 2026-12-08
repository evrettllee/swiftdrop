import { expect, test } from '@playwright/test';
import { ORDER_STATUS } from '@/shared/api';
import { HEADER_SORT_DIRECTION } from '@/shared/ui/table';
import type { RecentOrder } from '../api/admin-user-card';
import { DEFAULT_USER_ORDER_SORT, sortRecentOrders, USER_ORDER_SORT_KEY } from './orders-sort';

const RECENT: RecentOrder[] = [
  {
    orderId: 101,
    createdAt: new Date('2026-12-01T08:00:00.000Z'),
    from: 'Якуба Коласа 10',
    to: 'Независимости 5',
    price: 25,
    status: ORDER_STATUS.DELIVERED,
  },
  {
    orderId: 103,
    createdAt: new Date('2026-12-03T12:00:00.000Z'),
    from: 'Аэродромная 4',
    to: 'Кирова 2',
    price: null,
    status: ORDER_STATUS.IN_TRANSIT,
  },
  {
    orderId: 102,
    createdAt: new Date('2026-12-02T10:00:00.000Z'),
    from: 'Богдановича 18',
    to: 'Победителей 1',
    price: 120,
    status: ORDER_STATUS.CANCELLED,
  },
];

test('should sort user recent orders by date descending by default', () => {
  expect(sortRecentOrders(RECENT, DEFAULT_USER_ORDER_SORT).map((o) => o.orderId)).toEqual([
    103, 102, 101,
  ]);
});

test('should sort user recent orders by route, price with nulls last, and status', () => {
  expect(
    sortRecentOrders(RECENT, `${USER_ORDER_SORT_KEY.ROUTE}:${HEADER_SORT_DIRECTION.ASC}`).map(
      (o) => o.orderId,
    ),
  ).toEqual([103, 102, 101]);
  expect(
    sortRecentOrders(RECENT, `${USER_ORDER_SORT_KEY.PRICE}:${HEADER_SORT_DIRECTION.DESC}`).map(
      (o) => o.orderId,
    ),
  ).toEqual([102, 101, 103]);
  expect(
    sortRecentOrders(RECENT, `${USER_ORDER_SORT_KEY.PRICE}:${HEADER_SORT_DIRECTION.ASC}`).map(
      (o) => o.orderId,
    ),
  ).toEqual([101, 102, 103]);
  expect(
    sortRecentOrders(RECENT, `${USER_ORDER_SORT_KEY.STATUS}:${HEADER_SORT_DIRECTION.ASC}`).map(
      (o) => o.orderId,
    ),
  ).toEqual([103, 101, 102]);
});
