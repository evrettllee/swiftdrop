import { expect, test } from '@playwright/test';
import { ORDER_STATUS, PAYMENT_STATUS } from '../../../shared/api';
import { buildOrderPriceChangeState, readOrderPriceChangeNotice } from './price-change';

const BASE_ORDER = {
  orderId: 42,
  status: ORDER_STATUS.PENDING,
  price: 21.2,
  currency: 'BYN',
  payment: null,
};

test('should return notice when order is pending and price changed', () => {
  const state = buildOrderPriceChangeState(42, {
    previousPrice: 9.23,
    currentPrice: 21.2,
    currency: 'BYN',
  });

  expect(readOrderPriceChangeNotice(state, BASE_ORDER)).toEqual({
    previousPrice: 9.23,
    currentPrice: 21.2,
    currency: 'BYN',
  });
});

test('should return null when order id, status, currency, payment or price does not allow notice', () => {
  const state = buildOrderPriceChangeState(42, {
    previousPrice: 9.23,
    currentPrice: 21.2,
    currency: 'BYN',
  });

  expect(readOrderPriceChangeNotice(state, { ...BASE_ORDER, orderId: 99 })).toBeNull();
  expect(
    readOrderPriceChangeNotice(state, { ...BASE_ORDER, status: ORDER_STATUS.CONFIRMED }),
  ).toBeNull();
  expect(
    readOrderPriceChangeNotice(state, { ...BASE_ORDER, status: ORDER_STATUS.CANCELLED }),
  ).toBeNull();
  expect(
    readOrderPriceChangeNotice(state, {
      ...BASE_ORDER,
      payment: {
        status: PAYMENT_STATUS.PAID,
        amountUsd: 10,
        refundStatus: null,
        refundRequiresReview: false,
        refundedAt: null,
      },
    }),
  ).toBeNull();
  expect(readOrderPriceChangeNotice(state, { ...BASE_ORDER, currency: 'USD' })).toBeNull();
  expect(readOrderPriceChangeNotice(state, { ...BASE_ORDER, price: 9.23 })).toBeNull();
  expect(readOrderPriceChangeNotice(null, BASE_ORDER)).toBeNull();
  expect(readOrderPriceChangeNotice({ priceChange: { orderId: '42' } }, BASE_ORDER)).toBeNull();
});
