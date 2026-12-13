import { randomUUID } from 'node:crypto';
import { HttpStatus } from '@nestjs/common';
import Stripe from 'stripe';
import { MS_PER_SECOND } from '@/common/constants/time.constants';
import { StripeCheckoutApi } from '@/integrations/stripe/contracts/stripe-checkout.contract';
import type {
  StripeRefundState,
  StripeSessionLink,
  StripeSessionState,
} from '@/integrations/stripe/types/stripe.types';

export const FAKE_CHECKOUT_PAGE_URL = 'https://checkout.stripe.com/c/pay/';
const SESSION_ID_PREFIX = 'cs_test_';
const REFUND_ID_PREFIX = 're_test_';
const MISSING_RESOURCE_CODE = 'resource_missing';
const DEFAULT_REFUND_AMOUNT_MINOR = 304;
const DEFAULT_REFUND_CURRENCY = 'usd';

function stripeRequestError(statusCode: HttpStatus, message: string): Stripe.errors.StripeError {
  return new Stripe.errors.StripeInvalidRequestError({
    type: 'invalid_request_error',
    statusCode,
    message,
    ...(statusCode === HttpStatus.NOT_FOUND ? { code: MISSING_RESOURCE_CODE } : {}),
  });
}

export class FakeStripeCheckoutClient extends StripeCheckoutApi {
  private readonly sessions = new Map<string, StripeSessionState>();
  private readonly refunds = new Map<string, StripeRefundState>();
  private readonly refundsByKey = new Map<string, StripeRefundState>();

  createSession(params?: Stripe.Checkout.SessionCreateParams): Promise<StripeSessionLink> {
    const id = `${SESSION_ID_PREFIX}${randomUUID().replaceAll('-', '')}`;
    const item = params?.line_items?.[0]?.price_data;
    const orderId = params?.metadata?.orderId;

    this.sessions.set(id, {
      status: 'open',
      payment_status: 'unpaid',
      payment_intent: null,
      amount_total: item?.unit_amount ?? null,
      currency: item?.currency ?? null,
      metadata: orderId !== undefined && orderId !== null ? { orderId: String(orderId) } : null,
    });

    return Promise.resolve({ id, url: `${FAKE_CHECKOUT_PAGE_URL}${id}` });
  }

  expireSession(sessionId: string): Promise<void> {
    const session = this.sessions.get(sessionId);

    if (session === undefined) {
      return Promise.reject(this.missingSession(sessionId));
    }

    if (session.status !== 'open') {
      return Promise.reject(
        stripeRequestError(HttpStatus.BAD_REQUEST, `Session ${sessionId} is not open`),
      );
    }

    this.sessions.set(sessionId, { ...session, status: 'expired' });

    return Promise.resolve();
  }

  retrieveSession(sessionId: string): Promise<StripeSessionState> {
    const session = this.sessions.get(sessionId);

    return session === undefined
      ? Promise.reject(this.missingSession(sessionId))
      : Promise.resolve({ ...session });
  }

  createRefund(paymentIntent: string, idempotencyKey: string): Promise<StripeRefundState> {
    const cached = this.refundsByKey.get(idempotencyKey);

    if (cached) {
      return Promise.resolve({ ...cached });
    }

    const session = this.findSessionByPaymentIntent(paymentIntent);
    const id = `${REFUND_ID_PREFIX}${randomUUID().replaceAll('-', '')}`;
    const created: StripeRefundState = {
      id,
      status: 'succeeded',
      payment_intent: paymentIntent,
      amount: session?.amount_total ?? DEFAULT_REFUND_AMOUNT_MINOR,
      currency: session?.currency ?? DEFAULT_REFUND_CURRENCY,
      created: Math.floor(Date.now() / MS_PER_SECOND),
      failure_reason: undefined,
      pending_reason: undefined,
      next_action: undefined,
    };

    this.refunds.set(id, created);
    this.refundsByKey.set(idempotencyKey, created);

    return Promise.resolve({ ...created });
  }

  retrieveRefund(refundId: string): Promise<StripeRefundState> {
    const refund = this.refunds.get(refundId);

    return refund === undefined
      ? Promise.reject(this.missingRefund(refundId))
      : Promise.resolve({ ...refund });
  }

  listRefunds(paymentIntent: string): Promise<StripeRefundState[]> {
    const matches = Array.from(this.refunds.values())
      .filter((refund) => {
        const ref =
          typeof refund.payment_intent === 'string'
            ? refund.payment_intent
            : refund.payment_intent?.id;

        return ref === paymentIntent;
      })
      .reverse()
      .map((refund) => ({ ...refund }));

    return Promise.resolve(matches);
  }

  seedRefund(refund: StripeRefundState, idempotencyKey?: string): void {
    this.refunds.set(refund.id, { ...refund });
    if (idempotencyKey) {
      this.refundsByKey.set(idempotencyKey, { ...refund });
    }
  }

  private findSessionByPaymentIntent(paymentIntent: string): StripeSessionState | undefined {
    return Array.from(this.sessions.values()).find((session) => {
      const ref =
        typeof session.payment_intent === 'string'
          ? session.payment_intent
          : session.payment_intent?.id;

      return ref === paymentIntent;
    });
  }

  private missingSession(sessionId: string): Stripe.errors.StripeError {
    return stripeRequestError(HttpStatus.NOT_FOUND, `No such checkout.session: ${sessionId}`);
  }

  private missingRefund(refundId: string): Stripe.errors.StripeError {
    return stripeRequestError(HttpStatus.NOT_FOUND, `No such refund: ${refundId}`);
  }
}
