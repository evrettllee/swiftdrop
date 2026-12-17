import type { Database, Transaction } from '@/database/database.module';
import { PENDING_PAYMENT_OUTCOME } from '../constants/payments.constants';
import type { PaymentCancellationService } from './payment-cancellation.service';
import type { PaymentRefundService } from './payment-refund.service';
import { PaymentReconciliationService } from './payment-reconciliation.service';
import { queueDatabase } from '@test/support/queue-database';

const NOW = new Date('2026-12-10T10:00:00Z');

function makeRow(paymentId: number, orderId: number, status: 'pending' | 'paid') {
  return {
    paymentId,
    orderId,
    amountUsd: '3.04',
    checkoutSessionId: `cs_${paymentId}`,
    status,
    paidAt: NOW,
    refundStatus: null,
    refundInitiatedAt: null,
    refundLastCheckedAt: null,
    refundNextRetryAt: null,
    refundRequiresReview: false,
  };
}

function txDatabase(results: readonly unknown[][]): Database {
  const fake = queueDatabase(results);

  return {
    select: (...args: Parameters<Database['select']>) => fake.db.select(...args),
    update: (...args: Parameters<Database['update']>) => fake.db.update(...args),
    transaction: <T>(work: (tx: Transaction) => Promise<T>) => work(fake.tx),
  } as unknown as Database;
}

describe('PaymentReconciliationService', () => {
  it('should claim each eligible payment just-in-time and reconcile with its claim token', async () => {
    const db = txDatabase([
      [{ paymentId: 1 }, { paymentId: 2 }],
      [{ orderId: 10 }],
      [{ orderStatus: 'cancelled' }],
      [makeRow(1, 10, 'pending')],
      [],
      [{ orderId: 20 }],
      [{ orderStatus: 'cancelled' }],
      [makeRow(2, 20, 'paid')],
      [],
    ]);
    const reconcilePendingPayment = jest
      .fn()
      .mockResolvedValue({ pendingOutcome: PENDING_PAYMENT_OUTCOME.FAILED, refundEffect: null });
    const processRefund = jest.fn().mockResolvedValue('refunded');
    const service = new PaymentReconciliationService(
      db,
      { reconcilePendingPayment } as unknown as PaymentCancellationService,
      { processRefund } as unknown as PaymentRefundService,
    );

    const summary = await service.reconcileCancelledOrders(NOW);

    expect(reconcilePendingPayment).toHaveBeenCalledWith(
      expect.objectContaining({ paymentId: 1, claimAt: NOW }),
      NOW,
      undefined,
      NOW,
    );
    expect(processRefund).toHaveBeenCalledWith(
      2,
      expect.objectContaining({
        checkExistingRefunds: true,
        allowCreateRefund: true,
        throwOnTransientFailure: false,
        expectedClaimAt: NOW,
        now: NOW,
      }),
    );
    expect(summary).toEqual({
      orderCount: 2,
      failedOrderCount: 0,
      processedCount: 2,
      confirmedCount: 1,
      pendingCount: 0,
      skippedCount: 0,
      failedCount: 0,
      outcomes: { failed: 1, refunded: 1, left_pending: 0 },
    });
  });

  it('should skip candidate without external calls when eligibility vanished before JIT claim', async () => {
    const db = txDatabase([
      [{ paymentId: 7 }],
      [{ orderId: 70 }],
      [{ orderStatus: 'confirmed' }],
      [makeRow(7, 70, 'paid')],
    ]);
    const processRefund = jest.fn();
    const service = new PaymentReconciliationService(
      db,
      { reconcilePendingPayment: jest.fn() } as unknown as PaymentCancellationService,
      { processRefund } as unknown as PaymentRefundService,
    );

    const summary = await service.reconcileScheduled(NOW);

    expect(processRefund).not.toHaveBeenCalled();
    expect(summary).toMatchObject({ orderCount: 0, processedCount: 0 });
  });

  it('should escalate ambiguous NULL settledPaymentId multi-settlement rows without calling processRefund', async () => {
    const db = txDatabase([
      [{ paymentId: 8 }],
      [{ orderId: 80 }],
      [{ orderStatus: 'confirmed', settledPaymentId: null, orderPaidAt: NOW }],
      [
        {
          paymentId: 8,
          orderId: 80,
          amountUsd: '3.04',
          checkoutSessionId: 'cs_8',
          status: 'paid',
          paidAt: NOW,
          refundStatus: null,
          refundInitiatedAt: null,
          refundLastCheckedAt: null,
          refundNextRetryAt: null,
          refundRequiresReview: false,
        },
        {
          paymentId: 9,
          orderId: 80,
          amountUsd: '3.04',
          checkoutSessionId: 'cs_9',
          status: 'paid',
          paidAt: NOW,
          refundStatus: null,
          refundInitiatedAt: null,
          refundLastCheckedAt: null,
          refundNextRetryAt: null,
          refundRequiresReview: false,
        },
      ],
      [],
    ]);
    const processRefund = jest.fn();
    const escalateAmbiguousSettlement = jest.fn().mockResolvedValue(undefined);
    const service = new PaymentReconciliationService(
      db,
      { reconcilePendingPayment: jest.fn() } as unknown as PaymentCancellationService,
      { processRefund, escalateAmbiguousSettlement } as unknown as PaymentRefundService,
    );

    const summary = await service.reconcileScheduled(NOW);

    expect(processRefund).not.toHaveBeenCalled();
    expect(escalateAmbiguousSettlement).toHaveBeenCalledWith(8, 80, NOW, NOW);
    expect(summary).toMatchObject({ processedCount: 1, failedCount: 1, failedOrderCount: 1 });
  });
});
