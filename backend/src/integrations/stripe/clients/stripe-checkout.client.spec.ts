import type { ConfigService } from '@nestjs/config';
import {
  STRIPE_REFUND_LIST_LIMIT,
  STRIPE_REFUND_LIST_MAX_PAGES,
  STRIPE_REFUND_LIST_TRUNCATED_ERROR,
} from '../constants/stripe.constants';
import { StripeCheckoutClient } from './stripe-checkout.client';

function createClientWithListMock(listMock: jest.Mock): StripeCheckoutClient {
  const config = { getOrThrow: () => 'sk_test_unit_only' } as unknown as ConfigService;
  const instance = new StripeCheckoutClient(config);

  Reflect.set(instance, 'stripe', {
    refunds: { list: listMock },
  });

  return instance;
}

describe('StripeCheckoutClient.listRefunds', () => {
  it('should paginate using starting_after until has_more is false', async () => {
    const listMock = jest
      .fn()
      .mockResolvedValueOnce({ data: [{ id: 're_1' }], has_more: true })
      .mockResolvedValueOnce({ data: [{ id: 're_2' }], has_more: false });
    const client = createClientWithListMock(listMock);

    const refunds = await client.listRefunds('pi_paginated');

    expect(refunds.map((item) => item.id)).toEqual(['re_1', 're_2']);
    expect(listMock).toHaveBeenNthCalledWith(1, {
      payment_intent: 'pi_paginated',
      limit: STRIPE_REFUND_LIST_LIMIT,
    });
    expect(listMock).toHaveBeenNthCalledWith(2, {
      payment_intent: 'pi_paginated',
      limit: STRIPE_REFUND_LIST_LIMIT,
      starting_after: 're_1',
    });
  });

  it('should fail closed when refund pagination exceeds the safety page limit', async () => {
    const listMock = jest
      .fn()
      .mockImplementation(() => Promise.resolve({ data: [{ id: 're_loop' }], has_more: true }));
    const client = createClientWithListMock(listMock);

    await expect(client.listRefunds('pi_overflow')).rejects.toThrow(
      STRIPE_REFUND_LIST_TRUNCATED_ERROR,
    );
    expect(listMock).toHaveBeenCalledTimes(STRIPE_REFUND_LIST_MAX_PAGES);
  });
});
