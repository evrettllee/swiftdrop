import { is, SQL } from 'drizzle-orm';
import { PgDialect } from 'drizzle-orm/pg-core';
import type { Database } from '@/database/database.module';
import { PaymentSettlementService } from './payment-settlement.service';

const dialect = new PgDialect({ casing: 'snake_case' });

function fakeDatabase(returned: unknown[]) {
  const sets: Record<string, unknown>[] = [];
  const chain = {
    set: (values: Record<string, unknown>) => {
      sets.push(values);

      return chain;
    },
    where: () => chain,
    returning: () => Promise.resolve(returned),
  };
  const db = { update: () => chain } as unknown as Database;

  return { db, sets };
}

const PAID_DETAILS = {
  sessionId: 'cs_1',
  paymentRef: 'pi_1',
  orderId: 42,
  amountMinor: 304,
  currency: 'usd',
};

describe('PaymentSettlementService', () => {
  it('should keep the time of the payment by the database clock when it turns paid', async () => {
    const { db, sets } = fakeDatabase([{ paymentId: 7, orderId: 42 }]);

    await expect(new PaymentSettlementService(db).markPaid(PAID_DETAILS)).resolves.toEqual({
      paymentId: 7,
      orderId: 42,
    });

    const [values] = sets;
    expect(values).toMatchObject({ status: 'paid', stripePaymentId: 'pi_1' });
    expect(is(values.paidAt, SQL) && dialect.sqlToQuery(values.paidAt).sql).toBe('now()');
  });

  it('should report nothing when currency or amountMinor is invalid', async () => {
    const update = jest.fn();
    const db = { update } as unknown as Database;

    await expect(
      new PaymentSettlementService(db).markPaid({ ...PAID_DETAILS, currency: 'eur' }),
    ).resolves.toBeUndefined();
    await expect(
      new PaymentSettlementService(db).markPaid({ ...PAID_DETAILS, amountMinor: -5 }),
    ).resolves.toBeUndefined();
    expect(update).not.toHaveBeenCalled();
  });

  it('should report nothing for a payment already settled', async () => {
    const { db } = fakeDatabase([]);

    await expect(new PaymentSettlementService(db).markPaid(PAID_DETAILS)).resolves.toBeUndefined();
  });

  it('should clear refundNextRetryAt when marking a pending payment failed', async () => {
    const { db, sets } = fakeDatabase([]);

    await expect(
      new PaymentSettlementService(db).markFailed('cs_expired'),
    ).resolves.toBeUndefined();
    expect(sets).toEqual([{ status: 'failed', refundNextRetryAt: null }]);
  });
});
