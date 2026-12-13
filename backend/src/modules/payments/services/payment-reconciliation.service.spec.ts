import type { Database, Transaction } from '@/database/database.module';
import { PENDING_PAYMENT_OUTCOME } from '../constants/payments.constants';
import type { PaymentCancellationService } from './payment-cancellation.service';
import type { PaymentRefundService } from './payment-refund.service';
import { PaymentReconciliationService } from './payment-reconciliation.service';
import { queueDatabase } from '@test/support/queue-database';

const NOW = new Date('2026-12-10T10:00:00Z');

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
      [
        {
          paymentId: 1,
          orderId: 10,
          amountUsd: '3.04',
          checkoutSessionId: 'cs_1',
          status: 'pending',
          refundStatus: null,
          refundInitiatedAt: null,
          refundLastCheckedAt: null,
          refundNextRetryAt: null,
          refundRequiresReview: false,
        },
      ],
      [],
      [{ orderId: 20 }],
      [{ orderStatus: 'cancelled' }],
      [
        {
          paymentId: 2,
          orderId: 20,
          amountUsd: '3.04',
          checkoutSessionId: 'cs_2',
          status: 'paid',
          refundStatus: null,
          refundInitiatedAt: null,
          refundLastCheckedAt: null,
          refundNextRetryAt: null,
          refundRequiresReview: false,
        },
      ],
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
      [
        {
          paymentId: 7,
          orderId: 70,
          amountUsd: '3.04',
          checkoutSessionId: 'cs_7',
          status: 'paid',
          refundStatus: null,
          refundInitiatedAt: null,
          refundLastCheckedAt: null,
          refundNextRetryAt: null,
          refundRequiresReview: false,
        },
      ],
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
});
