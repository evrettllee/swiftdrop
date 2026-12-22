import { ORDER_STATUS_VALUES, type OrderStatus } from '@/common/enums/order-status.enum';
import { PAYMENT_STATUS } from '@/common/enums/payment-status.enum';
import type { SettledPaymentRow } from './manager-order-related-queries';
import { isConfirmPaymentBlocked, toPayment } from './order-detail-payment';

const AT = new Date('2026-10-29T10:00:00.000Z');
const LATER = new Date('2026-10-29T11:00:00.000Z');
const BASE_PAYMENT = {
  refundStatus: null,
  refundRequiresReview: false,
  refundFailureCode: null,
} as const;

describe('toPayment', () => {
  it.each([
    ['unpaid', [], null, { state: 'unpaid', paidAt: null, refundedAt: null }],
    [
      'paid',
      [{ paymentId: 1, status: 'paid', paidAt: AT, refundedAt: null, ...BASE_PAYMENT }],
      null,
      { state: 'paid', paidAt: AT, refundedAt: null },
    ],
    [
      'refunded',
      [{ paymentId: 1, status: 'refunded', paidAt: AT, refundedAt: LATER, ...BASE_PAYMENT }],
      null,
      { state: 'refunded', paidAt: AT, refundedAt: LATER },
    ],
    [
      'still paid after second refund',
      [
        { paymentId: 1, status: 'paid', paidAt: AT, refundedAt: null, ...BASE_PAYMENT },
        { paymentId: 2, status: 'refunded', paidAt: LATER, refundedAt: LATER, ...BASE_PAYMENT },
      ],
      1,
      { state: 'paid', paidAt: AT, refundedAt: null },
    ],
  ] as const)('should resolve payment state as %s', (_, rows, settledId, expected) => {
    expect(toPayment(rows, settledId)).toEqual({ ...expected, ...BASE_PAYMENT });
  });

  it('should prefer settledPaymentId even when primary is refunded and an excess row remains paid', () => {
    expect(
      toPayment(
        [
          { paymentId: 1, status: 'refunded', paidAt: AT, refundedAt: LATER, ...BASE_PAYMENT },
          { paymentId: 2, status: 'paid', paidAt: LATER, refundedAt: null, ...BASE_PAYMENT },
        ],
        1,
      ),
    ).toEqual({ state: 'refunded', paidAt: AT, refundedAt: LATER, ...BASE_PAYMENT });
  });

  it('should flag ambiguous multi-settlement rows when settledPaymentId and unique paidAt are absent', () => {
    expect(
      toPayment(
        [
          { paymentId: 1, status: 'paid', paidAt: AT, refundedAt: null, ...BASE_PAYMENT },
          { paymentId: 2, status: 'refunded', paidAt: AT, refundedAt: LATER, ...BASE_PAYMENT },
        ],
        null,
        AT,
      ),
    ).toEqual({
      state: 'paid',
      paidAt: AT,
      refundedAt: null,
      refundStatus: null,
      refundRequiresReview: true,
      refundFailureCode: 'ambiguous_settlement',
    });
  });

  it('should ignore excess payment review flags when settledPaymentId points to a valid primary payment', () => {
    const rows: readonly SettledPaymentRow[] = [
      { paymentId: 1, status: PAYMENT_STATUS.PAID, paidAt: AT, refundedAt: null, ...BASE_PAYMENT },
      {
        paymentId: 2,
        status: PAYMENT_STATUS.PAID,
        paidAt: LATER,
        refundedAt: null,
        refundStatus: 'failed',
        refundRequiresReview: true,
        refundFailureCode: 'retry_exhausted',
      },
    ];

    expect(toPayment(rows, 1)).toEqual({
      state: 'paid',
      paidAt: AT,
      refundedAt: null,
      ...BASE_PAYMENT,
    });
    expect(isConfirmPaymentBlocked(rows, 1)).toBe(false);
  });

  it('should satisfy status count assumption', () => {
    expect(ORDER_STATUS_VALUES.length).toBeGreaterThan(0);
    const sample: OrderStatus = 'pending';
    expect(sample).toBe('pending');
  });
});
