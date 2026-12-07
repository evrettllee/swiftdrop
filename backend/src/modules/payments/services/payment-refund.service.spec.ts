import { is, SQL } from 'drizzle-orm';
import { PgDialect } from 'drizzle-orm/pg-core';
import type { OrderTransaction } from '@/common/database/order-status-transition';
import type { Database, Transaction } from '@/database/database.module';
import type { NotificationsService } from '@/modules/notifications/services/notifications.service';
import {
  attachOrderTransactionContext,
  readOrderTransactionContext,
} from '@/modules/tracking/utils/order-transaction-context';
import type { PaymentGateway } from '../contracts/payment-gateway.contract';
import { PaymentRefundService } from './payment-refund.service';

const dialect = new PgDialect({ casing: 'snake_case' });

function fakeDatabase(
  payment: { status: string; paymentRef: string | null } | undefined,
  updatedRows: { orderId: number }[] = [{ orderId: 10 }],
) {
  const sets: Record<string, unknown>[] = [];
  let selectCount = 0;
  const selectChain = {
    from: () => selectChain,
    where: () => selectChain,
    limit: () => {
      selectCount += 1;

      return Promise.resolve(selectCount === 1 ? (payment ? [payment] : []) : [{ clientId: 99 }]);
    },
  };
  const updateChain = {
    set: (values: Record<string, unknown>) => {
      sets.push(values);

      return updateChain;
    },
    where: () => updateChain,
    returning: () => Promise.resolve(updatedRows),
  };
  const db = {
    select: () => selectChain,
    update: () => updateChain,
    transaction: <T>(work: (tx: Transaction) => Promise<T>) => work(db as unknown as Transaction),
  } as unknown as Database;

  return { db, sets };
}

function service(db: Database) {
  const refund = jest.fn().mockResolvedValue(undefined);
  const gateway = { refund } as unknown as PaymentGateway;
  const createInTx = jest.fn().mockResolvedValue([]);
  const publish = jest.fn();
  const notifications = { createInTx, publish } as unknown as NotificationsService;

  return {
    refunds: new PaymentRefundService(db, gateway, notifications),
    refund,
    createInTx,
    publish,
  };
}

describe('PaymentRefundService', () => {
  it('should keep the time of the refund by the database clock once the money is back', async () => {
    const { db, sets } = fakeDatabase({ status: 'paid', paymentRef: 'pi_1' });
    const { refunds, refund } = service(db);

    await expect(refunds.refundPayment(5)).resolves.toBe(true);

    expect(refund).toHaveBeenCalledWith('pi_1');
    const [values] = sets;
    expect(values).toMatchObject({ status: 'refunded' });
    expect(is(values.refundedAt, SQL) && dialect.sqlToQuery(values.refundedAt).sql).toBe('now()');
  });

  it('should change nothing when the refund fails in the payment system', async () => {
    const { db, sets } = fakeDatabase({ status: 'paid', paymentRef: 'pi_1' });
    const { refunds, refund } = service(db);
    refund.mockRejectedValue(new Error('declined'));

    await expect(refunds.refundPayment(5)).rejects.toThrow('declined');

    expect(sets).toEqual([]);
  });

  it('should leave a payment that is not paid alone', async () => {
    const { db, sets } = fakeDatabase({ status: 'refunded', paymentRef: 'pi_1' });
    const { refunds, refund } = service(db);

    await expect(refunds.refundPayment(5)).resolves.toBe(false);

    expect(refund).not.toHaveBeenCalled();
    expect(sets).toEqual([]);
  });

  it('should return false when a concurrent refund already transitioned the row', async () => {
    const { db } = fakeDatabase({ status: 'paid', paymentRef: 'pi_1' }, []);
    const { refunds, refund, publish } = service(db);

    await expect(refunds.refundPayment(5)).resolves.toBe(false);

    expect(refund).toHaveBeenCalledWith('pi_1');
    expect(publish).not.toHaveBeenCalled();
  });

  it('should update inside the caller order transaction and defer notification publish when orderTx is provided', async () => {
    const { db, sets } = fakeDatabase({ status: 'paid', paymentRef: 'pi_1' });
    const txSpy = jest.spyOn(db, 'transaction');
    const { refunds, publish, createInTx } = service(db);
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
