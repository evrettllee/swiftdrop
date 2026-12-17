import { expect, test } from '@playwright/test';
import { PAYMENT_VIEW } from '@/entities/order';
import { ORDER_STATUS, PAYMENT_REFUND_STATUS, PAYMENT_STATUS } from '@/shared/api';
import { getPaymentTime, getPaymentView } from './payment';
import { at, MINUTE, order, paid, refunded } from './status-line-fixture';

test('should distinguish active paid payment from all refund lifecycle views on cancelled orders', () => {
  expect(getPaymentView(order(ORDER_STATUS.CONFIRMED, paid))).toBe(PAYMENT_VIEW.PAID);
  expect(getPaymentView(order(ORDER_STATUS.PENDING))).toBe(PAYMENT_VIEW.UNPAID);
  expect(getPaymentView(order(ORDER_STATUS.CANCELLED, paid))).toBe(PAYMENT_VIEW.REFUND_PENDING);
  expect(
    getPaymentView(
      order(ORDER_STATUS.CANCELLED, {
        payment: { ...paid.payment, refundStatus: PAYMENT_REFUND_STATUS.PENDING },
      }),
    ),
  ).toBe(PAYMENT_VIEW.REFUND_PROCESSING);
  expect(
    getPaymentView(
      order(ORDER_STATUS.CANCELLED, {
        payment: { ...paid.payment, refundStatus: PAYMENT_REFUND_STATUS.REQUIRES_ACTION },
      }),
    ),
  ).toBe(PAYMENT_VIEW.REFUND_REQUIRES_ACTION);
  expect(
    getPaymentView(
      order(ORDER_STATUS.CANCELLED, {
        payment: { ...paid.payment, refundStatus: PAYMENT_REFUND_STATUS.FAILED },
      }),
    ),
  ).toBe(PAYMENT_VIEW.REFUND_FAILED);
  expect(
    getPaymentView(
      order(ORDER_STATUS.CANCELLED, {
        payment: { ...paid.payment, refundRequiresReview: true },
      }),
    ),
  ).toBe(PAYMENT_VIEW.REFUND_FAILED);
  expect(
    getPaymentView(
      order(ORDER_STATUS.AWAITING_CONFIRMATION, {
        payment: { ...paid.payment, refundRequiresReview: true },
      }),
    ),
  ).toBe(PAYMENT_VIEW.REVIEW_REQUIRED);
  expect(getPaymentView(order(ORDER_STATUS.CANCELLED, refunded))).toBe(PAYMENT_VIEW.REFUNDED);
});

test('should show refundedAt only once confirmed refunded and never while refund is pending', () => {
  const confirmedAt = at(MINUTE);
  const refundedOrder = order(ORDER_STATUS.CANCELLED, refunded, {
    [ORDER_STATUS.CONFIRMED]: MINUTE,
    [ORDER_STATUS.CANCELLED]: 20 * MINUTE,
  });
  const pendingRefundOrder = order(
    ORDER_STATUS.CANCELLED,
    { payment: { ...paid.payment, refundStatus: PAYMENT_REFUND_STATUS.PENDING } },
    { [ORDER_STATUS.CONFIRMED]: MINUTE, [ORDER_STATUS.CANCELLED]: 20 * MINUTE },
  );

  expect(
    getPaymentTime(
      order(
        ORDER_STATUS.CONFIRMED,
        { ...paid, paidAt: at(MINUTE), confirmedAt: at(3 * MINUTE) },
        { [ORDER_STATUS.AWAITING_CONFIRMATION]: MINUTE, [ORDER_STATUS.CONFIRMED]: 3 * MINUTE },
      ),
      PAYMENT_VIEW.PAID,
    ),
  ).toEqual(confirmedAt);
  expect(
    getPaymentTime(
      order(ORDER_STATUS.CONFIRMED, paid, { [ORDER_STATUS.CONFIRMED]: MINUTE }),
      PAYMENT_VIEW.PAID,
    ),
  ).toEqual(confirmedAt);
  expect(getPaymentTime(pendingRefundOrder, PAYMENT_VIEW.REFUND_PROCESSING)).toBeNull();
  expect(getPaymentTime(refundedOrder, PAYMENT_VIEW.REFUNDED)).toEqual(at(25 * MINUTE));
  expect(
    getPaymentTime(
      order(ORDER_STATUS.CANCELLED, {
        payment: {
          status: PAYMENT_STATUS.REFUNDED,
          amountUsd: 3.2,
          refundStatus: 'succeeded',
          refundRequiresReview: false,
          refundedAt: null,
        },
      }),
      PAYMENT_VIEW.REFUNDED,
    ),
  ).toBeNull();
});
