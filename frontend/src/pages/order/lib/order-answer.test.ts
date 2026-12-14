import { expect, test } from '@playwright/test';
import { isValidOrderId } from './order-answer';

test('should accept only safe positive integer order identifiers', () => {
  expect(isValidOrderId(1)).toBe(true);
  expect(isValidOrderId(990_006)).toBe(true);
  expect(isValidOrderId(Number.MAX_SAFE_INTEGER)).toBe(true);
});

test('should reject NaN, non-positive, fractional and unsafe integer order identifiers', () => {
  const invalidIds = [
    Number.NaN,
    0,
    -1,
    1.5,
    Number.POSITIVE_INFINITY,
    Number.NEGATIVE_INFINITY,
    Number.MAX_SAFE_INTEGER + 1,
  ];

  for (const id of invalidIds) {
    expect(isValidOrderId(id)).toBe(false);
  }
});
