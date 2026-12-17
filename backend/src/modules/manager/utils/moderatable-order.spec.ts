import { ConflictException } from '@nestjs/common';
import { PAYMENT_REFUND_STATUS } from '@/common/enums/payment-refund-status.enum';
import { PAYMENT_STATUS } from '@/common/enums/payment-status.enum';
import { queueDatabase } from '@test/support/queue-database';
import {
  MANAGER_MODERATION_MESSAGES,
  MODERATION_DEADLINE_EXPIRED_CODE,
} from '../constants/manager-moderation.constants';
import { assertModerationWithinWindow, hasActivePaidPayment } from './moderatable-order';

const PAID_AT = new Date('2026-10-30T10:00:00Z');
const WITHIN = new Date(PAID_AT.getTime() + 299_000);
const EXPIRED = new Date(PAID_AT.getTime() + 300_000);
const PAID_ROW = {
  paymentId: 10,
  status: PAYMENT_STATUS.PAID,
  refundStatus: null,
  refundInitiatedAt: null,
  refundRequiresReview: false,
};

describe('moderatable-order helpers', () => {
  it('should accept primary settled payment even with duplicate paid row or lower-id duplicate', async () => {
    const fake = queueDatabase([[PAID_ROW, { ...PAID_ROW, paymentId: 11 }]]);

    await expect(hasActivePaidPayment(fake.tx, 42, 10)).resolves.toBe(true);
    expect(fake.calls.some((call) => call.method === 'for')).toBe(true);
    expect(fake.calls.some((call) => call.method === 'orderBy')).toBe(true);

    await expect(
      hasActivePaidPayment(queueDatabase([[PAID_ROW, { ...PAID_ROW, paymentId: 11 }]]).tx, 42, 11),
    ).resolves.toBe(true);
  });

  it('should not promote excess PAID row when authoritative settled payment is refunded regardless of paymentId order', async () => {
    const originalRefunded = { ...PAID_ROW, paymentId: 10, status: PAYMENT_STATUS.REFUNDED };
    const excessClean = { ...PAID_ROW, paymentId: 11 };

    await expect(
      hasActivePaidPayment(queueDatabase([[originalRefunded, excessClean]]).tx, 42, 10),
    ).resolves.toBe(false);

    await expect(
      hasActivePaidPayment(
        queueDatabase([
          [
            { ...PAID_ROW, paymentId: 10 },
            { ...PAID_ROW, paymentId: 11, status: PAYMENT_STATUS.REFUNDED },
          ],
        ]).tx,
        42,
        11,
      ),
    ).resolves.toBe(false);
  });

  it('should refuse ambiguous historical multi-settlement rows when settledPaymentId is null', async () => {
    await expect(
      hasActivePaidPayment(
        queueDatabase([[PAID_ROW, { ...PAID_ROW, paymentId: 11 }]]).tx,
        42,
        null,
      ),
    ).resolves.toBe(false);
    await expect(
      hasActivePaidPayment(
        queueDatabase([
          [
            { ...PAID_ROW, status: PAYMENT_STATUS.REFUNDED },
            { ...PAID_ROW, paymentId: 11 },
          ],
        ]).tx,
        42,
        null,
      ),
    ).resolves.toBe(false);
  });

  it('should accept surviving clean PAID row after earlier failed payment attempt', async () => {
    const earlierFailed = { ...PAID_ROW, paymentId: 9, status: PAYMENT_STATUS.FAILED };
    const settledClean = { ...PAID_ROW, paymentId: 10 };

    await expect(
      hasActivePaidPayment(queueDatabase([[earlierFailed, settledClean]]).tx, 42),
    ).resolves.toBe(true);
  });

  it.each([
    ['no paid rows', [{ ...PAID_ROW, status: PAYMENT_STATUS.PENDING }]],
    ['refunded row', [{ ...PAID_ROW, status: PAYMENT_STATUS.REFUNDED }]],
    ['refund initiated', [{ ...PAID_ROW, refundInitiatedAt: WITHIN }]],
    ['requires review', [{ ...PAID_ROW, refundRequiresReview: true }]],
    ['pending refund', [{ ...PAID_ROW, refundStatus: PAYMENT_REFUND_STATUS.PENDING }]],
    [
      'requires_action refund',
      [{ ...PAID_ROW, refundStatus: PAYMENT_REFUND_STATUS.REQUIRES_ACTION }],
    ],
    ['failed refund', [{ ...PAID_ROW, refundStatus: PAYMENT_REFUND_STATUS.FAILED }]],
    ['canceled refund', [{ ...PAID_ROW, refundStatus: PAYMENT_REFUND_STATUS.CANCELED }]],
    [
      'primary refunding with duplicate paid',
      [
        { ...PAID_ROW, refundStatus: PAYMENT_REFUND_STATUS.PENDING },
        { ...PAID_ROW, paymentId: 11 },
      ],
    ],
  ])('should reject active payment check when %s', async (_label, paymentRows) => {
    const fake = queueDatabase([paymentRows]);

    await expect(hasActivePaidPayment(fake.tx, 42)).resolves.toBe(false);
  });

  it('should enforce exact moderation deadline unless within window', () => {
    expect(assertModerationWithinWindow(PAID_AT, WITHIN)).toEqual(WITHIN);
    expect(() => assertModerationWithinWindow(PAID_AT, EXPIRED)).toThrow(ConflictException);
    try {
      assertModerationWithinWindow(PAID_AT, EXPIRED);
    } catch (error) {
      expect((error as ConflictException).getResponse()).toMatchObject({
        code: MODERATION_DEADLINE_EXPIRED_CODE,
        message: MANAGER_MODERATION_MESSAGES.MODERATION_DEADLINE_EXPIRED,
      });
    }
  });
});
