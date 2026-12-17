import { is, SQL } from 'drizzle-orm';
import { PgDialect } from 'drizzle-orm/pg-core';
import type { OrderTransaction } from '@/common/database/order-status-transition';
import { PAYMENT_REFUND_STATUS } from '@/common/enums/payment-refund-status.enum';
import type { Database, Transaction } from '@/database/database.module';
import type { NotificationsService } from '@/modules/notifications/services/notifications.service';
import type { ServiceFailuresService } from '@/modules/service-failures/services/service-failures.service';
import type { OrderTransactionsService } from '@/modules/tracking/services/order-transactions.service';
import {
  attachOrderTransactionContext,
  readOrderTransactionContext,
} from '@/modules/tracking/utils/order-transaction-context';
import type { PaymentGateway } from '../contracts/payment-gateway.contract';
import { PaymentRefundSyncService } from './payment-refund-sync.service';
import { PaymentRefundTrackingService } from './payment-refund-tracking.service';
import { PaymentRefundService } from './payment-refund.service';

const dialect = new PgDialect({ casing: 'snake_case' });
const TARGET = {
  paymentId: 5,
  orderId: 10,
  status: 'paid',
  amountUsd: '3.04',
  stripePaymentId: 'pi_1',
  stripeRefundId: null,
  refundStatus: null,
  refundInitiatedAt: null,
  refundLastCheckedAt: null,
  refundRequiresReview: false,
};
const REFUND = {
  refundId: 're_1',
  paymentRef: 'pi_1',
  amountMinor: 304,
  currency: 'usd',
  status: PAYMENT_REFUND_STATUS.SUCCEEDED,
  createdAt: new Date('2026-10-29T10:00:00Z'),
  failureReason: null,
  pendingReason: null,
  nextActionType: null,
};

function fakeDatabase(payment?: Record<string, unknown>, rows: unknown[] = [{ orderId: 10 }]) {
  const sets: Record<string, unknown>[] = [];
  const locked = [{ ...TARGET, orderStatus: 'cancelled', settledPaymentId: null, clientId: 99 }];
  const ret = () => Promise.resolve(rows);
  const sel = {
    from: () => sel,
    innerJoin: () => sel,
    where: () => sel,
    limit: () =>
      Object.assign(Promise.resolve(payment ? [payment] : []), {
        for: () => Promise.resolve(locked),
      }),
  };
  const upd = {
    set: (v: Record<string, unknown>) => {
      sets.push(v);
      return upd;
    },
    where: () => Object.assign(Promise.resolve(rows), { returning: ret }),
  };
  const db = {
    select: () => sel,
    update: () => upd,
    transaction: <T>(work: (tx: Transaction) => Promise<T>) => work(db as unknown as Transaction),
  } as unknown as Database;
  return { db, sets };
}

function buildService(db: Database) {
  const refund = jest.fn().mockResolvedValue(REFUND);
  const gw = { refund, getRefund: jest.fn(), listRefunds: jest.fn() } as unknown as PaymentGateway;
  const createInTx = jest.fn().mockResolvedValue([]);
  const publish = jest.fn();
  const failures = { record: jest.fn() } as unknown as ServiceFailuresService;
  const sync = new PaymentRefundSyncService(
    db,
    { createInTx, publish } as unknown as NotificationsService,
    failures,
    { run: jest.fn() } as unknown as OrderTransactionsService,
  );
  const refunds = new PaymentRefundService(
    db,
    gw,
    sync,
    new PaymentRefundTrackingService(db, failures),
  );
  return { refunds, refund, createInTx, publish };
}

describe('PaymentRefundService', () => {
  it('should keep the time of the refund by the database clock once Stripe confirms succeeded', async () => {
    const { db, sets } = fakeDatabase(TARGET);
    const { refunds, refund } = buildService(db);
    await expect(refunds.refundPayment(5)).resolves.toBe(true);
    expect(refund).toHaveBeenCalledWith('pi_1');
    const row = sets.find((entry) => entry.status === 'refunded');
    expect(row).toMatchObject({
      status: 'refunded',
      stripeRefundId: 're_1',
      refundStatus: 'succeeded',
    });
    expect(row && is(row.refundedAt, SQL) && dialect.sqlToQuery(row.refundedAt).sql).toBe(
      'coalesce("payments"."refunded_at", now())',
    );
  });

  it('should keep payment paid and emit no notification when refund is pending', async () => {
    const { db, sets } = fakeDatabase(TARGET);
    const { refunds, refund, publish, createInTx } = buildService(db);
    const pending = { ...REFUND, refundId: 're_pending', status: PAYMENT_REFUND_STATUS.PENDING };
    refund.mockResolvedValue(pending);
    await expect(refunds.refundPayment(5)).resolves.toBe(false);
    expect(sets.some((entry) => entry.status === 'refunded')).toBe(false);
    expect(sets).toContainEqual(
      expect.objectContaining({ refundStatus: 'pending', stripeRefundId: 're_pending' }),
    );
    expect(createInTx).not.toHaveBeenCalled();
    expect(publish).not.toHaveBeenCalled();
  });

  it('should record transient error retry state and leave non-paid or raced rows untouched', async () => {
    const { db: errDb, sets: errSets } = fakeDatabase(TARGET, [{ attempts: 1 }]);
    const errSvc = buildService(errDb);
    errSvc.refund.mockRejectedValue(new Error('declined'));
    await expect(errSvc.refunds.refundPayment(5)).rejects.toThrow('declined');
    expect(errSets.some((entry) => entry.refundNextRetryAt instanceof Date)).toBe(true);

    const { db: doneDb, sets: doneSets } = fakeDatabase({ ...TARGET, status: 'refunded' });
    const doneSvc = buildService(doneDb);
    await expect(doneSvc.refunds.refundPayment(5)).resolves.toBe(false);
    expect(doneSvc.refund).not.toHaveBeenCalled();
    expect(doneSets).toEqual([]);

    const { db: raceDb } = fakeDatabase(TARGET, []);
    await expect(buildService(raceDb).refunds.refundPayment(5)).resolves.toBe(false);
  });

  it('should update inside orderTx and defer notification publish when orderTx is provided', async () => {
    const { db, sets } = fakeDatabase(TARGET);
    const txSpy = jest.spyOn(db, 'transaction');
    const { refunds, publish, createInTx } = buildService(db);
    const orderTx: OrderTransaction = {
      tx: db as unknown as Transaction,
      statusChanges: [],
      courierChanges: [],
    };
    attachOrderTransactionContext(orderTx);
    await expect(refunds.refundPayment(5, orderTx)).resolves.toBe(true);
    expect(txSpy).not.toHaveBeenCalled();
    expect(createInTx).not.toHaveBeenCalled();
    expect(publish).not.toHaveBeenCalled();
    expect(sets).toHaveLength(1);
    expect(readOrderTransactionContext(orderTx)?.extraNotifications).toHaveLength(1);
  });
});
