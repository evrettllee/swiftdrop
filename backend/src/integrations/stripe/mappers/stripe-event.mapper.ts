import type Stripe from 'stripe';
import { MS_PER_SECOND } from '@/common/constants/time.constants';
import {
  CHECKOUT_SESSION_STATUS,
  PAYMENT_EVENT,
} from '@/modules/payments/constants/payments.constants';
import type {
  CheckoutSessionState,
  CheckoutSessionStatus,
  ExpiredEvent,
  PaidEvent,
  PaymentEvent,
} from '@/modules/payments/types/payments.types';
import {
  STRIPE_EVENT,
  STRIPE_METADATA_ORDER_ID_KEY,
  STRIPE_PAYMENT_STATUS_PAID,
} from '../constants/stripe.constants';
import type { StripeSessionState } from '../types/stripe.types';
import { toRefundEvent } from './stripe-refund.mapper';

function readOrderId(session: Pick<StripeSessionState, 'metadata'>): number | null {
  const orderId = Number(session.metadata?.[STRIPE_METADATA_ORDER_ID_KEY]);

  return Number.isInteger(orderId) && orderId > 0 ? orderId : null;
}

function readPaymentRef(session: Pick<StripeSessionState, 'payment_intent'>): string | null {
  const paymentIntent = session.payment_intent;

  return typeof paymentIntent === 'string' ? paymentIntent : (paymentIntent?.id ?? null);
}

function readAmountMinor(amountTotal: number | null): number | null {
  return typeof amountTotal === 'number' && Number.isInteger(amountTotal) && amountTotal >= 0
    ? amountTotal
    : null;
}

function readCurrency(currency: string | null): string | null {
  const trimmed = typeof currency === 'string' ? currency.trim().toLowerCase() : '';

  return trimmed.length > 0 ? trimmed : null;
}

function readEventTimestamp(seconds: number | null | undefined): Date | undefined {
  return typeof seconds === 'number' && Number.isFinite(seconds) && seconds >= 0
    ? new Date(seconds * MS_PER_SECOND)
    : undefined;
}

function toPaidEvent(session: Stripe.Checkout.Session, createdSeconds?: number): PaidEvent | null {
  const orderId = readOrderId(session);
  const paymentRef = readPaymentRef(session);
  const amountMinor = readAmountMinor(session.amount_total);
  const currency = readCurrency(session.currency);
  const paidAt = readEventTimestamp(createdSeconds);
  let event: PaidEvent | null = null;

  // A session completed with an unpaid status waits for a delayed payment method.
  if (
    session.payment_status === STRIPE_PAYMENT_STATUS_PAID &&
    orderId !== null &&
    paymentRef &&
    amountMinor !== null &&
    currency !== null
  ) {
    event = {
      type: PAYMENT_EVENT.PAID,
      orderId,
      sessionId: session.id,
      paymentRef,
      amountMinor,
      currency,
      ...(paidAt !== undefined ? { paidAt } : {}),
    };
  }

  return event;
}

function toExpiredEvent(session: Stripe.Checkout.Session): ExpiredEvent | null {
  const orderId = readOrderId(session);
  let event: ExpiredEvent | null = null;

  if (orderId !== null) {
    event = { type: PAYMENT_EVENT.EXPIRED, orderId, sessionId: session.id };
  }

  return event;
}

// A status Stripe may add later counts as open: such a payment is left to the webhook.
function toSessionStatus(status: Stripe.Checkout.Session.Status | null): CheckoutSessionStatus {
  let result: CheckoutSessionStatus = CHECKOUT_SESSION_STATUS.OPEN;

  if (status === CHECKOUT_SESSION_STATUS.COMPLETE) {
    result = CHECKOUT_SESSION_STATUS.COMPLETE;
  } else if (status === CHECKOUT_SESSION_STATUS.EXPIRED) {
    result = CHECKOUT_SESSION_STATUS.EXPIRED;
  }

  return result;
}

export function mapStripeSession(session: StripeSessionState): CheckoutSessionState {
  return {
    status: toSessionStatus(session.status),
    isPaid: session.payment_status === STRIPE_PAYMENT_STATUS_PAID,
    paymentRef: readPaymentRef(session),
    orderId: readOrderId(session),
    amountMinor: readAmountMinor(session.amount_total),
    currency: readCurrency(session.currency),
  };
}

// Converts a Stripe notification to ours, notifications that are not needed give null.
export function mapStripeEvent(event: Stripe.Event): PaymentEvent | null {
  let result: PaymentEvent | null = null;

  switch (event.type) {
    case STRIPE_EVENT.COMPLETED:
    case STRIPE_EVENT.ASYNC_SUCCEEDED:
      result = toPaidEvent(event.data.object, event.created);
      break;
    case STRIPE_EVENT.EXPIRED:
      result = toExpiredEvent(event.data.object);
      break;
    case STRIPE_EVENT.REFUND_CREATED:
    case STRIPE_EVENT.REFUND_UPDATED:
    case STRIPE_EVENT.REFUND_FAILED:
      result = toRefundEvent(event.type, event.created, event.data.object);
      break;
    default:
      break;
  }

  return result;
}
