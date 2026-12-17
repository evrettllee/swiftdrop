import { Logger } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import type { ServiceFailuresService } from '@/modules/service-failures/services/service-failures.service';
import type { StripeCheckoutApi } from '../contracts/stripe-checkout.contract';
import { StripePaymentAdapter } from './stripe-payment.adapter';

describe('StripePaymentAdapter.createCheckoutSession', () => {
  it('should forward order metadata, currency, and integer minor amount to Stripe', async () => {
    jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    const createSession = jest.fn().mockResolvedValue({
      id: 'cs_test_meta_1',
      url: 'https://checkout.stripe.test/c/pay/cs_test_meta_1',
    });
    const client = { createSession } as unknown as StripeCheckoutApi;
    const config = { getOrThrow: () => 'whsec_swiftdrop_unit_only' } as unknown as ConfigService;
    const adapter = new StripePaymentAdapter(client, config, {} as ServiceFailuresService);

    const created = await adapter.createCheckoutSession({
      orderId: 91,
      amountMinor: 304,
      currency: 'usd',
      description: 'Доставка SwiftDrop, заказ №91',
      successUrl: 'https://swiftdrop.test/orders/91?payment=success',
      cancelUrl: 'https://swiftdrop.test/orders/91?payment=cancelled',
      expiresAt: new Date('2026-12-10T17:00:00Z'),
    });

    expect(created).toEqual({
      sessionId: 'cs_test_meta_1',
      url: 'https://checkout.stripe.test/c/pay/cs_test_meta_1',
    });
    expect(createSession).toHaveBeenCalledWith(
      expect.objectContaining({
        client_reference_id: '91',
        metadata: { orderId: '91' },
        line_items: [
          expect.objectContaining({
            price_data: expect.objectContaining({
              currency: 'usd',
              unit_amount: 304,
            }),
          }),
        ],
      }),
    );
  });

  it('should map created, retrieved, and existing refunds into domain GatewayRefund', async () => {
    const createRefund = jest.fn().mockResolvedValue({
      id: 're_pending_1',
      status: 'pending',
      payment_intent: 'pi_1',
      amount: 304,
      currency: 'usd',
      created: 1796896800,
    });
    const retrieveRefund = jest.fn().mockResolvedValue({
      id: 're_pending_1',
      status: 'requires_action',
      payment_intent: 'pi_1',
      amount: 304,
      currency: 'usd',
      created: 1796896810,
      next_action: { type: 'display_bank_transfer_instructions' },
    });
    const listRefunds = jest.fn().mockResolvedValue([
      {
        id: 're_existing_1',
        status: 'succeeded',
        payment_intent: 'pi_1',
        amount: 304,
        currency: 'usd',
        created: 1796896820,
      },
    ]);
    const client = { createRefund, retrieveRefund, listRefunds } as unknown as StripeCheckoutApi;
    const config = { getOrThrow: () => 'whsec_swiftdrop_unit_only' } as unknown as ConfigService;
    const adapter = new StripePaymentAdapter(client, config, {} as ServiceFailuresService);

    expect(await adapter.refund('pi_1')).toMatchObject({
      refundId: 're_pending_1',
      status: 'pending',
    });
    expect(await adapter.getRefund('re_pending_1')).toMatchObject({
      refundId: 're_pending_1',
      status: 'requires_action',
      nextActionType: 'display_bank_transfer_instructions',
    });
    expect(await adapter.listRefunds('pi_1')).toHaveLength(1);
  });
});
