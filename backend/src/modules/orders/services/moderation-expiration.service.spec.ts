import {
  MODERATION_DEADLINE_MS,
  MODERATION_EXPIRATION_REASON,
} from '@/common/constants/orders.constants';
import type { OrderTransaction } from '@/common/database/order-status-transition';
import { ORDER_STATUS } from '@/common/enums/order-status.enum';
import type { PaymentCancellationService } from '@/modules/payments/services/payment-cancellation.service';
import type { RealtimeEventsService } from '@/modules/realtime/services/realtime-events.service';
import type { OrderTransactionsService } from '@/modules/tracking/services/order-transactions.service';
import { queueDatabase } from '@test/support/queue-database';
import { PaidOrderExpirationService } from './paid-order-expiration.service';

const NOW = new Date('2026-10-30T10:30:00.000Z');
const OVERDUE_PAID_AT = new Date(NOW.getTime() - MODERATION_DEADLINE_MS);
const FRESH_PAID_AT = new Date(NOW.getTime() - MODERATION_DEADLINE_MS + 1000);
const CANCELLED = {
  orderId: 42,
  status: ORDER_STATUS.CANCELLED,
  estimatedDeliveryAt: null,
  statusChangedAt: NOW,
  courierId: null,
};

function setUp(moderationIds: number[], txResults: unknown[][]) {
  const queues = [moderationIds, []];
  const chain = {
    from: () => chain,
    where: () => chain,
    orderBy: () => chain,
    limit: () => Promise.resolve((queues.shift() ?? []).map((orderId) => ({ orderId }))),
  };
  const txFake = queueDatabase(txResults);
  const db = { select: () => chain } as unknown as ConstructorParameters<
    typeof PaidOrderExpirationService
  >[0];
  const log: string[] = [];
  const run = jest.fn(async (work: (orderTx: OrderTransaction) => Promise<unknown>) => {
    const result = await work({ tx: txFake.tx, statusChanges: [], courierChanges: [] });
    log.push('commit');
    return result;
  });
  const releaseOrderPayments = jest.fn(async (orderId: number) => {
    log.push(`refund ${orderId}`);
    return 'refunded';
  });
  const events = { toCourier: jest.fn() };
  const service = new PaidOrderExpirationService(
    db,
    { releaseOrderPayments } as unknown as PaymentCancellationService,
    events as unknown as RealtimeEventsService,
    { run } as unknown as OrderTransactionsService,
  );
  return { service, txFake, log, events, releaseOrderPayments };
}

describe('PaidOrderExpirationService moderation timeout', () => {
  it('should expire overdue awaiting_confirmation orders at 5m without revoking offers', async () => {
    const { service, txFake, log, events } = setUp(
      [42],
      [
        [{ status: ORDER_STATUS.AWAITING_CONFIRMATION, courierId: null, paidAt: OVERDUE_PAID_AT }],
        [CANCELLED],
        [],
      ],
    );

    await expect(service.expireEligible(NOW)).resolves.toBe(1);

    expect(txFake.calls.filter((c) => c.method === 'values').map((c) => c.args[0])).toEqual([
      {
        orderId: 42,
        status: ORDER_STATUS.CANCELLED,
        changedBy: null,
        comment: MODERATION_EXPIRATION_REASON,
        changedAt: NOW,
      },
    ]);
    expect(events.toCourier).not.toHaveBeenCalled();
    expect(log).toEqual(['commit', 'refund 42']);
  });

  it('should skip awaiting_confirmation order if approved or still within 5m after locking', async () => {
    const s1 = setUp(
      [42],
      [[{ status: ORDER_STATUS.CONFIRMED, courierId: null, paidAt: OVERDUE_PAID_AT }]],
    );
    await expect(s1.service.expireEligible(NOW)).resolves.toBe(0);
    expect(s1.releaseOrderPayments).not.toHaveBeenCalled();

    const s2 = setUp(
      [42],
      [[{ status: ORDER_STATUS.AWAITING_CONFIRMATION, courierId: null, paidAt: FRESH_PAID_AT }]],
    );
    await expect(s2.service.expireEligible(NOW)).resolves.toBe(0);
    expect(s2.releaseOrderPayments).not.toHaveBeenCalled();
  });
});
