import { ServiceUnavailableException } from '@nestjs/common';
import { queueDatabase } from '@test/support/queue-database';
import { CHECKOUT_SESSION_STATUS, SESSION_EXPIRE_RESULT } from '../constants/payments.constants';
import type { PaymentGateway } from '../contracts/payment-gateway.contract';
import { PaymentAttemptsService } from './payment-attempts.service';

function makeService(expireResult: string, getCheckoutSession = jest.fn()) {
  const fake = queueDatabase([[{ paymentId: 11, sessionId: 'cs_prev_1' }], []]);
  const gateway = {
    expireCheckoutSession: jest.fn().mockResolvedValue(expireResult),
    getCheckoutSession,
  } as unknown as PaymentGateway;

  return {
    service: new PaymentAttemptsService(gateway),
    fake,
    gateway,
  };
}

describe('PaymentAttemptsService', () => {
  it('should mark pending attempt failed when Stripe expires the session', async () => {
    const { service, fake } = makeService(SESSION_EXPIRE_RESULT.EXPIRED);

    await expect(service.closePending(fake.tx, 5)).resolves.toBeUndefined();
    expect(fake.calls.find((c) => c.method === 'set')?.args[0]).toEqual({
      status: 'failed',
      refundNextRetryAt: null,
    });
  });

  it('should mark pending attempt failed when session is not open on Stripe because it expired', async () => {
    const getCheckoutSession = jest.fn().mockResolvedValue({
      status: CHECKOUT_SESSION_STATUS.EXPIRED,
      isPaid: false,
      paymentRef: null,
      orderId: 5,
      amountMinor: 304,
      currency: 'usd',
    });
    const { service, fake } = makeService(SESSION_EXPIRE_RESULT.NOT_OPEN, getCheckoutSession);

    await expect(service.closePending(fake.tx, 5)).resolves.toBeUndefined();
    expect(getCheckoutSession).toHaveBeenCalledWith('cs_prev_1');
    expect(fake.calls.find((c) => c.method === 'set')?.args[0]).toEqual({
      status: 'failed',
      refundNextRetryAt: null,
    });
  });

  it('should refuse new attempt when not-open session is paid or not expired', async () => {
    const getCheckoutSession = jest.fn().mockResolvedValue({
      status: CHECKOUT_SESSION_STATUS.COMPLETE,
      isPaid: true,
      paymentRef: 'pi_paid',
      orderId: 5,
      amountMinor: 304,
      currency: 'usd',
    });
    const { service, fake } = makeService(SESSION_EXPIRE_RESULT.NOT_OPEN, getCheckoutSession);

    await expect(service.closePending(fake.tx, 5)).rejects.toThrow(ServiceUnavailableException);
  });
});
