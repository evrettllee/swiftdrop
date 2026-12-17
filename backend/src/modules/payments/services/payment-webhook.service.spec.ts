import { Logger } from '@nestjs/common';
import {
  MODERATION_DEADLINE_MS,
  MODERATION_EXPIRATION_REASON,
  PAYMENT_DEADLINE_MS,
} from '@/common/constants/orders.constants';
import type { OrderTransaction } from '@/common/database/order-status-transition';
import { ORDER_STATUS } from '@/common/enums/order-status.enum';
import type { OrderTransactionsService } from '@/modules/tracking/services/order-transactions.service';
import { queueDatabase } from '@test/support/queue-database';
import { PAYMENT_EVENT } from '../constants/payments.constants';
import type { PaymentGateway } from '../contracts/payment-gateway.contract';
import type { PaymentRefundWebhookService } from './payment-refund-webhook.service';
import type { PaymentSettlementService } from './payment-settlement.service';
import { PaymentWebhookService } from './payment-webhook.service';

const NOW = new Date('2026-10-30T10:30:00.000Z');

function setUp(
  orderRow: { orderId: number; status: string; clientId: number; createdAt: Date },
  paidAt: Date,
) {
  const fake = queueDatabase([
    [orderRow],
    [{ orderId: 42, status: ORDER_STATUS.AWAITING_CONFIRMATION }],
    [],
  ]);
  const event = {
    type: PAYMENT_EVENT.PAID,
    sessionId: 'cs_1',
    paymentRef: 'pi_1',
    orderId: 42,
    amountMinor: 1000,
    currency: 'usd',
    paidAt,
  };
  const refundExcessOrCancelled = jest.fn(async () => undefined);
  const gateway = { parseWebhook: jest.fn(() => event) } as unknown as PaymentGateway;
  const refundWebhook = { refundExcessOrCancelled } as unknown as PaymentRefundWebhookService;
  const settlement = {
    markPaid: jest.fn(async () => ({ paymentId: 10, orderId: 42 })),
  } as unknown as PaymentSettlementService;
  const orderTransactions = {
    run: jest.fn((work: (orderTx: OrderTransaction) => Promise<unknown>) =>
      work({ tx: fake.tx, statusChanges: [], courierChanges: [] }),
    ),
  } as unknown as OrderTransactionsService;
  const service = new PaymentWebhookService(gateway, refundWebhook, settlement, orderTransactions);

  return { service, fake, refundExcessOrCancelled };
}

describe('PaymentWebhookService', () => {
  beforeEach(() => jest.useFakeTimers().setSystemTime(NOW));
  afterEach(() => jest.useRealTimers());

  it('should move paid pending order into awaiting_confirmation and trigger moderation queue', async () => {
    const paidAt = new Date(NOW.getTime() - 60_000);
    const { service, fake, refundExcessOrCancelled } = setUp(
      {
        orderId: 42,
        status: ORDER_STATUS.PENDING,
        clientId: 7,
        createdAt: new Date(NOW.getTime() - 120_000),
      },
      paidAt,
    );

    await service.process(Buffer.from('{}'), 'sig');

    expect(fake.calls.find((c) => c.method === 'set')?.args[0]).toMatchObject({
      status: ORDER_STATUS.AWAITING_CONFIRMATION,
      settledPaymentId: expect.anything(),
    });
    expect(refundExcessOrCancelled).toHaveBeenCalledWith('cs_1');
  });

  it('should cancel order on payment deadline expiration or delayed moderation timeout', async () => {
    jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    const paidLate = new Date(NOW.getTime() - 60_000);
    const expiredCreated = new Date(paidLate.getTime() - PAYMENT_DEADLINE_MS);
    const s1 = setUp(
      { orderId: 42, status: ORDER_STATUS.PENDING, clientId: 7, createdAt: expiredCreated },
      paidLate,
    );
    await s1.service.process(Buffer.from('{}'), 'sig');
    expect(s1.fake.calls.find((c) => c.method === 'values')?.args[0]).toMatchObject({
      status: ORDER_STATUS.CANCELLED,
      comment: undefined,
    });

    const delayedPaid = new Date(NOW.getTime() - MODERATION_DEADLINE_MS);
    const s2 = setUp(
      {
        orderId: 42,
        status: ORDER_STATUS.PENDING,
        clientId: 7,
        createdAt: new Date(delayedPaid.getTime() - 60_000),
      },
      delayedPaid,
    );
    await s2.service.process(Buffer.from('{}'), 'sig');
    expect(s2.fake.calls.find((c) => c.method === 'values')?.args[0]).toMatchObject({
      status: ORDER_STATUS.CANCELLED,
      comment: MODERATION_EXPIRATION_REASON,
    });
  });
});
