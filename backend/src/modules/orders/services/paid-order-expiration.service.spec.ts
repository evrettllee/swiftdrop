import { Logger, ServiceUnavailableException } from '@nestjs/common';
import { DatabaseError } from 'pg';
import {
  PG_DEADLOCK_DETECTED_CODE,
  PG_LOCK_NOT_AVAILABLE_CODE,
  PG_UNIQUE_VIOLATION_CODE,
} from '@/common/constants/database.constants';
import {
  MANUAL_ASSIGNMENT_DEADLINE_MS,
  PAID_ORDER_EXPIRATION_REASON,
} from '@/common/constants/orders.constants';
import type { OrderTransaction } from '@/common/database/order-status-transition';
import { ORDER_STATUS } from '@/common/enums/order-status.enum';
import type { PaymentCancellationService } from '@/modules/payments/services/payment-cancellation.service';
import { SOCKET_EVENTS } from '@/modules/realtime/constants/socket-events.constants';
import type { RealtimeEventsService } from '@/modules/realtime/services/realtime-events.service';
import type { OrderTransactionsService } from '@/modules/tracking/services/order-transactions.service';
import { queueDatabase } from '@test/support/queue-database';
import { PaidOrderExpirationService } from './paid-order-expiration.service';

const NOW = new Date('2026-10-30T10:30:00.000Z');
const OVERDUE_PAID_AT = new Date(NOW.getTime() - MANUAL_ASSIGNMENT_DEADLINE_MS);
const FRESH_PAID_AT = new Date(NOW.getTime() - MANUAL_ASSIGNMENT_DEADLINE_MS + 1000);
const CANCELLED = {
  orderId: 42,
  status: ORDER_STATUS.CANCELLED,
  estimatedDeliveryAt: null,
  statusChangedAt: NOW,
  courierId: null,
};

function failedQuery(code: string): Error {
  const cause = Object.assign(new DatabaseError('database error', 0, 'error'), { code });

  return new Error('Failed query', { cause });
}

function setUp(
  candidateIds: number[],
  txResults: unknown[][],
  options: { runError?: Error; refundError?: Error } = {},
) {
  const queues = [[], candidateIds];
  const expiredChain = {
    from: () => expiredChain,
    where: () => expiredChain,
    orderBy: () => expiredChain,
    limit: () => Promise.resolve((queues.shift() ?? []).map((orderId) => ({ orderId }))),
  };
  const txFake = queueDatabase(txResults);
  const db = { select: () => expiredChain } as unknown as ConstructorParameters<
    typeof PaidOrderExpirationService
  >[0];
  const log: string[] = [];
  const run = jest.fn(async (work: (orderTx: OrderTransaction) => Promise<unknown>) => {
    if (options.runError) throw options.runError;
    const result = await work({ tx: txFake.tx, statusChanges: [], courierChanges: [] });
    log.push('commit');
    return result;
  });
  const releaseOrderPayments = jest.fn(async (orderId: number) => {
    if (options.refundError) throw options.refundError;
    log.push(`refund ${orderId}`);
    return 'refunded';
  });
  const events = {
    toCourier: jest.fn((courierId: number, event: string) => log.push(`${event}:${courierId}`)),
  };
  const service = new PaidOrderExpirationService(
    db,
    { releaseOrderPayments } as unknown as PaymentCancellationService,
    events as unknown as RealtimeEventsService,
    { run } as unknown as OrderTransactionsService,
  );

  return { service, txFake, log, releaseOrderPayments, events };
}

describe('PaidOrderExpirationService', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('should revoke offers, cancel order with system reason, commit, then release payments', async () => {
    const { service, txFake, log } = setUp(
      [42],
      [
        [
          {
            status: ORDER_STATUS.AWAITING_MANUAL_ASSIGNMENT,
            courierId: null,
            paidAt: OVERDUE_PAID_AT,
          },
        ],
        [{ offerId: 9, courierId: 4 }],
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
        comment: PAID_ORDER_EXPIRATION_REASON,
        changedAt: NOW,
      },
    ]);
    expect(log).toEqual(['commit', `${SOCKET_EVENTS.OFFER_CLOSED}:4`, 'refund 42']);
  });

  it('should keep the committed cancellation even when Stripe refund throws after commit', async () => {
    const logError = jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    const { service, log } = setUp(
      [42],
      [
        [{ status: ORDER_STATUS.CONFIRMED, courierId: null, paidAt: OVERDUE_PAID_AT }],
        [],
        [CANCELLED],
        [],
      ],
      { refundError: new ServiceUnavailableException('stripe down') },
    );

    await expect(service.expireEligible(NOW)).resolves.toBe(1);

    expect(log).toEqual(['commit']);
    expect(logError).toHaveBeenCalledTimes(1);
  });

  it.each([
    [{ status: ORDER_STATUS.COURIER_ASSIGNED, courierId: 5, paidAt: OVERDUE_PAID_AT }],
    [{ status: ORDER_STATUS.CONFIRMED, courierId: 5, paidAt: OVERDUE_PAID_AT }],
    [{ status: ORDER_STATUS.CANCELLED, courierId: null, paidAt: OVERDUE_PAID_AT }],
    [{ status: ORDER_STATUS.CONFIRMED, courierId: null, paidAt: FRESH_PAID_AT }],
    [{ status: ORDER_STATUS.CONFIRMED, courierId: null, paidAt: null }],
  ])('should skip revalidated ineligible order %j after locking', async (lockedRow) => {
    const { service, releaseOrderPayments, txFake } = setUp([42], [[lockedRow]]);

    await expect(service.expireEligible(NOW)).resolves.toBe(0);

    expect(releaseOrderPayments).not.toHaveBeenCalled();
    expect(txFake.calls.filter((c) => c.method === 'set')).toEqual([]);
  });

  it.each([PG_LOCK_NOT_AVAILABLE_CODE, PG_DEADLOCK_DETECTED_CODE])(
    'should leave a busy order for the next run on lock conflict %s',
    async (code) => {
      const warn = jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
      const { service } = setUp([42], [], { runError: failedQuery(code) });

      await expect(service.expireEligible(NOW)).resolves.toBe(0);

      expect(warn).toHaveBeenCalledWith('Paid order 42 is busy, it is left for the next run');
    },
  );

  it('should log unexpected failure as error and continue batch processing', async () => {
    const logError = jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    const { service } = setUp([42], [], { runError: failedQuery(PG_UNIQUE_VIOLATION_CODE) });

    await expect(service.expireEligible(NOW)).resolves.toBe(0);

    expect(logError).toHaveBeenCalledTimes(1);
  });
});
