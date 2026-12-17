import type Stripe from 'stripe';

export type StripeSessionLink = Pick<Stripe.Checkout.Session, 'id' | 'url'>;

export type StripeSessionState = Pick<
  Stripe.Checkout.Session,
  'status' | 'payment_status' | 'payment_intent' | 'amount_total' | 'currency' | 'metadata'
>;

export type StripeRefundState = Pick<
  Stripe.Refund,
  | 'id'
  | 'status'
  | 'payment_intent'
  | 'amount'
  | 'currency'
  | 'created'
  | 'failure_reason'
  | 'pending_reason'
  | 'next_action'
>;
