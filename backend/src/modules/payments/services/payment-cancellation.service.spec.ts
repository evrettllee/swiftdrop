import type { Database } from '@/database/database.module';
import type { PaymentGateway } from '../contracts/payment-gateway.contract';
import { ORDER_REFUND } from '../constants/payments.constants';
import type { OrderRefund, PendingPaymentOutcome } from '../types/payments.types';
import { PaymentCancellationService } from './payment-cancellation.service';
import type { PaymentRefundService } from './payment-refund.service';
import type { PaymentSettlementService } from './payment-settlement.service';

function setUp(pending: PendingPaymentOutcome[], paidRefund: OrderRefund) {
  const refundOrderPaymentsSummary = jest.fn().mockResolvedValue(paidRefund);
  const service = new PaymentCancellationService(
    {
      select: () => ({
        from: () => ({
          where: () => ({
            orderBy: () => Promise.resolve(pending.map((_, index) => ({ paymentId: index + 1 }))),
            limit: () => Promise.resolve([]),
          }),
        }),
      }),
    } as unknown as Database,
    {} as PaymentGateway,
    { refundOrderPaymentsSummary } as unknown as PaymentRefundService,
    {} as PaymentSettlementService,
  );
  let callIndex = 0;

  jest.spyOn(service, 'reconcilePendingPayment').mockImplementation(() => {
    const outcome = pending[callIndex];

    callIndex += 1;

    return Promise.resolve({
      pendingOutcome: outcome,
      refundEffect:
        outcome === 'refunded' ? 'refunded' : outcome === 'left_pending' ? 'pending' : null,
    });
  });

  return { service, refundOrderPaymentsSummary };
}

describe('PaymentCancellationService.releaseOrderPayments', () => {
  it.each([
    [[], ORDER_REFUND.NONE, ORDER_REFUND.NONE],
    [['failed'], ORDER_REFUND.NONE, ORDER_REFUND.NONE],
    [[], ORDER_REFUND.REFUNDED, ORDER_REFUND.REFUNDED],
    [['refunded'], ORDER_REFUND.NONE, ORDER_REFUND.REFUNDED],
    [['left_pending'], ORDER_REFUND.NONE, ORDER_REFUND.PENDING],
    [['left_pending'], ORDER_REFUND.REFUNDED, ORDER_REFUND.PENDING],
    [[], ORDER_REFUND.REQUIRES_ACTION, ORDER_REFUND.REQUIRES_ACTION],
    [['left_pending'], ORDER_REFUND.FAILED, ORDER_REFUND.FAILED],
  ] as const)(
    'should combine pending outcomes %j and paid refund %s into %s',
    async (pending, paidRefund, expected) => {
      const { service, refundOrderPaymentsSummary } = setUp([...pending], paidRefund);

      await expect(service.releaseOrderPayments(42)).resolves.toBe(expected);
      expect(refundOrderPaymentsSummary).toHaveBeenCalledWith(42, undefined);
    },
  );
});
