import { PENDING_PAYMENT_OUTCOME } from '../constants/payments.constants';
import type { PaymentCancellationService } from './payment-cancellation.service';
import type { PaymentRefundService } from './payment-refund.service';
import { PaymentReconciliationService } from './payment-reconciliation.service';
import { queueDatabase } from '@test/support/queue-database';

describe('PaymentReconciliationService', () => {
  it('should reconcile pending and lingering paid payments of cancelled orders', async () => {
    const fake = queueDatabase([[{ orderId: 10 }], [{ orderId: 20 }]]);
    const releasePendingPayments = jest.fn().mockResolvedValue([PENDING_PAYMENT_OUTCOME.FAILED]);
    const refundOrderPayments = jest.fn().mockResolvedValue(1);
    const service = new PaymentReconciliationService(
      fake.db,
      { releasePendingPayments } as unknown as PaymentCancellationService,
      { refundOrderPayments } as unknown as PaymentRefundService,
    );

    const summary = await service.reconcileCancelledOrders();

    expect(releasePendingPayments).toHaveBeenCalledWith(10);
    expect(refundOrderPayments).toHaveBeenCalledWith(20);
    expect(summary).toEqual({
      orderCount: 2,
      failedOrderCount: 0,
      outcomes: {
        failed: 1,
        refunded: 1,
        left_pending: 0,
      },
    });
  });
});
