import type { ConflictException } from '@nestjs/common';
import { MODERATION_DEADLINE_MS } from '@/common/constants/orders.constants';
import { ORDER_STATUS } from '@/common/enums/order-status.enum';
import { PAYMENT_STATUS } from '@/common/enums/payment-status.enum';
import type { OrderDispatchService } from '@/modules/assignment/services/order-dispatch.service';
import type { PaymentCancellationService } from '@/modules/payments/services/payment-cancellation.service';
import { fakeAssignment, insertCalls } from '@test/support/manager-assignment-fakes';
import { MODERATION_DEADLINE_EXPIRED_CODE } from '../constants/manager-moderation.constants';
import { ManagerOrderModerationService } from './manager-order-moderation.service';

const PAID_AT = new Date('2026-10-30T10:00:00Z');
const WITHIN = new Date(PAID_AT.getTime() + MODERATION_DEADLINE_MS - 1000);
const EXPIRED = new Date(PAID_AT.getTime() + MODERATION_DEADLINE_MS);
const PAID_ROW = {
  paymentId: 10,
  status: PAYMENT_STATUS.PAID,
  refundStatus: null,
  refundInitiatedAt: null,
  refundRequiresReview: false,
};
const CONFIRMED_ROW = {
  orderId: 42,
  status: ORDER_STATUS.CONFIRMED,
  estimatedDeliveryAt: null,
  statusChangedAt: WITHIN,
  courierId: null,
};

function createClockControlledService(results: unknown[][], targetTime: Date) {
  const fakes = fakeAssignment(results);
  const service = new ManagerOrderModerationService(
    fakes.orderTransactions,
    { dispatch: jest.fn(async () => undefined) } as unknown as OrderDispatchService,
    { releaseOrderPayments: jest.fn() } as unknown as PaymentCancellationService,
  );

  (fakes.orderTransactions.run as jest.Mock).mockImplementationOnce((work) => {
    let queries = 0;
    const wrappedTx = new Proxy(fakes.fake.tx, {
      get(target, prop) {
        if (prop === 'select') {
          queries += 1;
          if (queries === 2) {
            jest.setSystemTime(targetTime);
          }
        }

        return Reflect.get(target, prop);
      },
    });

    return work({ tx: wrappedTx, statusChanges: [], courierChanges: [] });
  });

  return { ...fakes, service };
}

describe('ManagerOrderModerationService deadline race protection', () => {
  it('should reject confirmation if deadline expires while checking payment eligibility', async () => {
    jest.useFakeTimers();
    try {
      jest.setSystemTime(WITHIN);
      const { service, fake } = createClockControlledService(
        [[{ status: ORDER_STATUS.AWAITING_CONFIRMATION, paidAt: PAID_AT }], [PAID_ROW]],
        EXPIRED,
      );

      const error = await service
        .confirm({ managerUserId: 7, orderId: 42 })
        .catch((err: unknown) => err);

      expect((error as ConflictException).getResponse()).toMatchObject({
        code: MODERATION_DEADLINE_EXPIRED_CODE,
      });
      expect(fake.consumed()).toBe(2);
    } finally {
      jest.useRealTimers();
    }
  });

  it('should record post-payment decision timestamp when confirming without explicit now', async () => {
    jest.useFakeTimers();
    try {
      jest.setSystemTime(new Date(PAID_AT.getTime() + 1000));
      const { service, fake } = createClockControlledService(
        [
          [{ status: ORDER_STATUS.AWAITING_CONFIRMATION, paidAt: PAID_AT }],
          [PAID_ROW],
          [CONFIRMED_ROW],
          [],
        ],
        WITHIN,
      );

      await expect(service.confirm({ managerUserId: 7, orderId: 42 })).resolves.toEqual({
        orderId: 42,
        status: ORDER_STATUS.CONFIRMED,
      });
      expect(insertCalls(fake)).toEqual([
        { orderId: 42, status: 'confirmed', changedBy: 7, comment: null, changedAt: WITHIN },
      ]);
    } finally {
      jest.useRealTimers();
    }
  });
});
