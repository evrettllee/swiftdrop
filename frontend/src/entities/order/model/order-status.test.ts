import { expect, test } from '@playwright/test';
import { ORDER_STATUS } from '../../../shared/api';
import { ORDER_SEARCHING_STATUSES } from './order-status';

test('should include only confirmed and awaiting manual assignment in searching statuses', () => {
  expect(ORDER_SEARCHING_STATUSES).toEqual([
    ORDER_STATUS.CONFIRMED,
    ORDER_STATUS.AWAITING_MANUAL_ASSIGNMENT,
  ]);
  expect(ORDER_SEARCHING_STATUSES).not.toContain(ORDER_STATUS.PENDING);
  expect(ORDER_SEARCHING_STATUSES).not.toContain(ORDER_STATUS.COURIER_ASSIGNED);
  expect(ORDER_SEARCHING_STATUSES).not.toContain(ORDER_STATUS.PICKED_UP);
  expect(ORDER_SEARCHING_STATUSES).not.toContain(ORDER_STATUS.IN_TRANSIT);
  expect(ORDER_SEARCHING_STATUSES).not.toContain(ORDER_STATUS.DELIVERED);
  expect(ORDER_SEARCHING_STATUSES).not.toContain(ORDER_STATUS.CANCELLED);
  expect(ORDER_SEARCHING_STATUSES).not.toContain(ORDER_STATUS.REJECTED);
});
