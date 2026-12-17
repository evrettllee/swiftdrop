import { Logger } from '@nestjs/common';
import { DatabaseError } from 'pg';
import {
  PG_DEADLOCK_DETECTED_CODE,
  PG_LOCK_NOT_AVAILABLE_CODE,
  PG_UNIQUE_VIOLATION_CODE,
} from '@/common/constants/database.constants';
import { PAYMENT_DEADLINE_MS } from '@/common/constants/orders.constants';
import type { OrderTransaction } from '@/common/database/order-status-transition';
import { ORDER_STATUS } from '@/common/enums/order-status.enum';
import type { Database } from '@/database/database.module';
import type { PaymentCancellationService } from '@/modules/payments/services/payment-cancellation.service';
import type { OrderTransactionsService } from '@/modules/tracking/services/order-transactions.service';
import { queueDatabase } from '@test/support/queue-database';
import { UnpaidOrdersService } from './unpaid-orders.service';

const NOW = new Date('2026-10-30T10:30:00.000Z');
const EXPIRED_CREATED_AT = new Date(NOW.getTime() - PAYMENT_DEADLINE_MS);
const FRESH_CREATED_AT = new Date(NOW.getTime() - PAYMENT_DEADLINE_MS + 1000);

function failedQuery(code: string): Error {
  const cause = Object.assign(new DatabaseError('database error', 0, 'error'), { code });

  return new Error('Failed query', { cause });
}

function setUp(options: { error?: Error; txRows?: unknown[][] } = {}) {
  const expired = {
    from: () => expired,
    where: () => expired,
    orderBy: () => expired,
    limit: () => Promise.resolve([{ orderId: 7 }]),
  };
  const txFake = queueDatabase(options.txRows ?? []);
  const db = { select: () => expired } as unknown as Database;
  const run = jest.fn(async (work: (orderTx: OrderTransaction) => Promise<unknown>) => {
    if (options.error) {
      throw options.error;
    }

    return work({ tx: txFake.tx, statusChanges: [], courierChanges: [] });
  });
  const releaseOrderPayments = jest.fn(async () => 'none');
  const service = new UnpaidOrdersService(
    db,
    { releaseOrderPayments } as unknown as PaymentCancellationService,
    { run } as unknown as OrderTransactionsService,
  );
  const warn = jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
  const logError = jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);

  return { service, warn, logError, txFake, releaseOrderPayments };
}

describe('UnpaidOrdersService.cancelExpired', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('should expire pending order strictly at 30m after acquiring lock and release payments', async () => {
    const { service, txFake, releaseOrderPayments } = setUp({
      txRows: [
        [{ status: ORDER_STATUS.PENDING, createdAt: EXPIRED_CREATED_AT }],
        [{ orderId: 7, status: ORDER_STATUS.CANCELLED }],
        [],
      ],
    });

    await expect(service.cancelExpired(NOW)).resolves.toBe(1);
    expect(txFake.calls.find((c) => c.method === 'for')?.args[0]).toBe('update');
    expect(releaseOrderPayments).toHaveBeenCalledTimes(1);
  });

  it('should skip orders that became paid or within 30m after locking', async () => {
    const s1 = setUp({
      txRows: [[{ status: ORDER_STATUS.AWAITING_CONFIRMATION, createdAt: EXPIRED_CREATED_AT }]],
    });
    await expect(s1.service.cancelExpired(NOW)).resolves.toBe(0);
    expect(s1.releaseOrderPayments).not.toHaveBeenCalled();

    const s2 = setUp({
      txRows: [[{ status: ORDER_STATUS.PENDING, createdAt: FRESH_CREATED_AT }]],
    });
    await expect(s2.service.cancelExpired(NOW)).resolves.toBe(0);
    expect(s2.releaseOrderPayments).not.toHaveBeenCalled();
  });

  it.each([PG_LOCK_NOT_AVAILABLE_CODE, PG_DEADLOCK_DETECTED_CODE])(
    'should leave a busy order for the next run on a lock conflict %s',
    async (code) => {
      const { service, warn, logError } = setUp({ error: failedQuery(code) });

      await expect(service.cancelExpired()).resolves.toBe(0);
      expect(warn).toHaveBeenCalledWith('Order 7 is busy, it is left for the next run');
      expect(logError).not.toHaveBeenCalled();
    },
  );

  it('should log any other failure as an error and go on', async () => {
    const { service, warn, logError } = setUp({ error: failedQuery(PG_UNIQUE_VIOLATION_CODE) });

    await expect(service.cancelExpired()).resolves.toBe(0);
    expect(warn).not.toHaveBeenCalled();
    expect(logError).toHaveBeenCalledTimes(1);
  });
});
