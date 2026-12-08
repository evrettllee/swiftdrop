import { expect, test } from '@playwright/test';
import { syncOrderAfterJoin } from './order-live-sync';

test('should ignore zero join count before room entry', () => {
  let orders = 0;
  let couriers = 0;

  syncOrderAfterJoin(0, {
    reloadOrder: () => {
      orders += 1;
    },
    reloadCourier: () => {
      couriers += 1;
    },
  });

  expect(orders).toBe(0);
  expect(couriers).toBe(0);
});

test('should reload only order details on initial room join without duplicating courier fetch', () => {
  let orders = 0;
  let couriers = 0;

  syncOrderAfterJoin(1, {
    reloadOrder: () => {
      orders += 1;
    },
    reloadCourier: () => {
      couriers += 1;
    },
  });

  expect(orders).toBe(1);
  expect(couriers).toBe(0);
});

test('should reload both order details and courier when rejoining after disconnect', () => {
  let orders = 0;
  let couriers = 0;

  syncOrderAfterJoin(2, {
    reloadOrder: () => {
      orders += 1;
    },
    reloadCourier: () => {
      couriers += 1;
    },
  });

  expect(orders).toBe(1);
  expect(couriers).toBe(1);
});
