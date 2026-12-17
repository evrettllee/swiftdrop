import { type ConflictException, NotFoundException } from '@nestjs/common';
import { MODERATION_DEADLINE_MS } from '@/common/constants/orders.constants';
import { ORDER_STATUS } from '@/common/enums/order-status.enum';
import { PAYMENT_STATUS } from '@/common/enums/payment-status.enum';
import type { OrderDispatchService } from '@/modules/assignment/services/order-dispatch.service';
import { ORDER_REFUND } from '@/modules/payments/constants/payments.constants';
import type { PaymentCancellationService } from '@/modules/payments/services/payment-cancellation.service';
import { fakeAssignment, insertCalls } from '@test/support/manager-assignment-fakes';
import {
  MODERATION_DEADLINE_EXPIRED_CODE,
  ORDER_NOT_CONFIRMABLE_CODE,
  ORDER_NOT_REJECTABLE_CODE,
} from '../constants/manager-moderation.constants';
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
const REJECTED_ROW = { ...CONFIRMED_ROW, status: ORDER_STATUS.REJECTED };

function setUp(results: unknown[][], dispatchError?: Error, refundError?: Error) {
  const fakes = fakeAssignment(results);
  const dispatch = jest.fn(async (orderId: number) => {
    if (dispatchError) throw dispatchError;
    fakes.log.push(`dispatch ${orderId}`);
  });
  const releaseOrderPayments = jest.fn(async (orderId: number) => {
    if (refundError) throw refundError;
    fakes.log.push(`refund ${orderId}`);
    return ORDER_REFUND.REFUNDED;
  });
  const service = new ManagerOrderModerationService(
    fakes.orderTransactions,
    { dispatch } as unknown as OrderDispatchService,
    { releaseOrderPayments } as unknown as PaymentCancellationService,
  );
  return { ...fakes, service, dispatch, releaseOrderPayments };
}

const errorCode = async (p: Promise<unknown>) =>
  ((await p.catch((e: unknown) => e)) as ConflictException).getResponse();

describe('ManagerOrderModerationService', () => {
  it('should confirm paid order within window, commit, then dispatch', async () => {
    const { service, fake, log } = setUp([
      [{ status: ORDER_STATUS.AWAITING_CONFIRMATION, paidAt: PAID_AT }],
      [PAID_ROW],
      [CONFIRMED_ROW],
      [],
    ]);
    await expect(service.confirm({ managerUserId: 7, orderId: 42, now: WITHIN })).resolves.toEqual({
      orderId: 42,
      status: ORDER_STATUS.CONFIRMED,
    });
    expect(log).toEqual(['commit', 'dispatch 42']);
    expect(insertCalls(fake)).toEqual([
      { orderId: 42, status: 'confirmed', changedBy: 7, comment: null, changedAt: WITHIN },
    ]);
  });

  it('should reject order with reason and return pending when Stripe release fails', async () => {
    const { service, fake, log } = setUp(
      [[{ status: ORDER_STATUS.AWAITING_CONFIRMATION, paidAt: PAID_AT }], [REJECTED_ROW], []],
      undefined,
      new Error('stripe unavailable'),
    );
    await expect(
      service.reject({ managerUserId: 7, orderId: 42, reason: 'Вне зоны', now: WITHIN }),
    ).resolves.toEqual({
      orderId: 42,
      status: ORDER_STATUS.REJECTED,
      refund: ORDER_REFUND.PENDING,
    });
    expect(log).toEqual(['commit']);
    expect(insertCalls(fake)[0]).toMatchObject({
      status: 'rejected',
      changedBy: 7,
      comment: 'Вне зоны',
    });
  });

  it('should reject moderation after 5m deadline, on missing order, or invalid status', async () => {
    await expect(
      setUp([[]]).service.confirm({ managerUserId: 7, orderId: 42, now: WITHIN }),
    ).rejects.toThrow(NotFoundException);
    expect(
      await errorCode(
        setUp([[{ status: ORDER_STATUS.AWAITING_CONFIRMATION, paidAt: PAID_AT }]]).service.confirm({
          managerUserId: 7,
          orderId: 42,
          now: EXPIRED,
        }),
      ),
    ).toMatchObject({ code: MODERATION_DEADLINE_EXPIRED_CODE });
    expect(
      await errorCode(
        setUp([[{ status: ORDER_STATUS.CONFIRMED, paidAt: PAID_AT }]]).service.confirm({
          managerUserId: 7,
          orderId: 42,
          now: WITHIN,
        }),
      ),
    ).toMatchObject({ code: ORDER_NOT_CONFIRMABLE_CODE });
    expect(
      await errorCode(
        setUp([[{ status: ORDER_STATUS.CONFIRMED, paidAt: PAID_AT }]]).service.reject({
          managerUserId: 7,
          orderId: 42,
          reason: 'x',
          now: WITHIN,
        }),
      ),
    ).toMatchObject({ code: ORDER_NOT_REJECTABLE_CODE });
  });
});
