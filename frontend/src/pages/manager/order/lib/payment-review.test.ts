import { expect, test } from '@playwright/test';
import { PAYMENT_VIEW } from '@/entities/order';
import { ORDER_STATUS } from '@/shared/api';
import { managerOrder } from './order-fixture';
import { resolvePaymentReviewNotice } from './payment-review';

test('should require check before confirmation for ambiguous settlement in moderation', () => {
  const order = managerOrder({
    status: ORDER_STATUS.AWAITING_CONFIRMATION,
    payment: {
      state: 'paid',
      paidAt: new Date('2026-12-17T10:00:00.000Z'),
      refundedAt: null,
      refundStatus: null,
      refundRequiresReview: true,
      refundFailureCode: 'ambiguous_settlement',
    },
  });

  expect(resolvePaymentReviewNotice(order, PAYMENT_VIEW.REVIEW_REQUIRED)).toEqual({
    toneClass: 'mt-1 text-caption text-warning',
    text: 'Обнаружена спорная или дублирующая оплата. Проверьте платёж в Stripe перед подтверждением.',
  });
});

test('should avoid pre-confirmation wording once order is confirmed or in manual assignment', () => {
  const order = managerOrder({
    status: ORDER_STATUS.AWAITING_MANUAL_ASSIGNMENT,
    payment: {
      state: 'paid',
      paidAt: new Date('2026-12-17T10:00:00.000Z'),
      refundedAt: null,
      refundStatus: null,
      refundRequiresReview: true,
      refundFailureCode: 'ambiguous_settlement',
    },
  });

  expect(resolvePaymentReviewNotice(order, PAYMENT_VIEW.REVIEW_REQUIRED)).toEqual({
    toneClass: 'mt-1 text-caption text-warning',
    text: 'Обнаружена спорная или дублирующая оплата. Проверьте платёж в Stripe.',
  });
});

test('should classify external post-pickup refund and generic review codes without false duplicate claim', () => {
  const postPickup = managerOrder({
    status: ORDER_STATUS.PICKED_UP,
    payment: {
      state: 'paid',
      paidAt: new Date('2026-12-17T10:00:00.000Z'),
      refundedAt: null,
      refundStatus: null,
      refundRequiresReview: true,
      refundFailureCode: 'post_pickup_external_refund',
    },
  });
  const genericConfirm = managerOrder({
    status: ORDER_STATUS.AWAITING_CONFIRMATION,
    payment: {
      state: 'paid',
      paidAt: new Date('2026-12-17T10:00:00.000Z'),
      refundedAt: null,
      refundStatus: null,
      refundRequiresReview: true,
      refundFailureCode: 'partial_refund',
    },
  });
  const genericActive = managerOrder({
    status: ORDER_STATUS.CONFIRMED,
    payment: {
      state: 'paid',
      paidAt: new Date('2026-12-17T10:00:00.000Z'),
      refundedAt: null,
      refundStatus: null,
      refundRequiresReview: true,
      refundFailureCode: null,
    },
  });

  expect(resolvePaymentReviewNotice(postPickup, PAYMENT_VIEW.REVIEW_REQUIRED)?.text).toBe(
    'Зафиксирован внешний возврат после забора посылки. Проверьте платёж в Stripe.',
  );
  expect(resolvePaymentReviewNotice(genericConfirm, PAYMENT_VIEW.REVIEW_REQUIRED)?.text).toBe(
    'Статус платежа требует ручной проверки. Проверьте платёж в Stripe перед подтверждением.',
  );
  expect(resolvePaymentReviewNotice(genericActive, PAYMENT_VIEW.REVIEW_REQUIRED)?.text).toBe(
    'Статус платежа требует ручной проверки. Проверьте платёж в Stripe.',
  );
});

test('should show refund failure hint on failed refund and null on normal payment', () => {
  const failedRefund = managerOrder({
    status: ORDER_STATUS.CANCELLED,
    payment: {
      state: 'paid',
      paidAt: new Date('2026-12-17T10:00:00.000Z'),
      refundedAt: null,
      refundStatus: 'failed',
      refundRequiresReview: true,
      refundFailureCode: 'retry_exhausted',
    },
  });
  const normal = managerOrder();

  expect(resolvePaymentReviewNotice(failedRefund, PAYMENT_VIEW.REFUND_FAILED)).toEqual({
    toneClass: 'mt-1 text-caption text-danger',
    text: 'Не удалось выполнить возврат. Проверьте платёж в Stripe.',
  });
  expect(resolvePaymentReviewNotice(normal, PAYMENT_VIEW.PAID)).toBeNull();
});
