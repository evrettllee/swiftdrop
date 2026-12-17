import type Stripe from 'stripe';
import { MS_PER_SECOND } from '@/common/constants/time.constants';
import type { CheckoutSessionInput } from '@/modules/payments/types/payments.types';
import {
  SINGLE_ITEM_QUANTITY,
  STRIPE_CHECKOUT_MODE,
  STRIPE_METADATA_ORDER_ID_KEY,
} from '../constants/stripe.constants';

export function buildCheckoutSessionParams(
  input: CheckoutSessionInput,
): Stripe.Checkout.SessionCreateParams {
  return {
    mode: STRIPE_CHECKOUT_MODE,
    line_items: [
      {
        quantity: SINGLE_ITEM_QUANTITY,
        price_data: {
          currency: input.currency,
          unit_amount: input.amountMinor,
          product_data: { name: input.description },
        },
      },
    ],
    success_url: input.successUrl,
    cancel_url: input.cancelUrl,
    expires_at: Math.floor(input.expiresAt.getTime() / MS_PER_SECOND),
    client_reference_id: String(input.orderId),
    metadata: { [STRIPE_METADATA_ORDER_ID_KEY]: String(input.orderId) },
  };
}
