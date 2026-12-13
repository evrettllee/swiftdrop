import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Stripe from 'stripe';
import { ENV_KEYS } from '@/config/env.constants';
import {
  STRIPE_REFUND_LIST_LIMIT,
  STRIPE_REFUND_LIST_MAX_PAGES,
  STRIPE_REFUND_LIST_TRUNCATED_ERROR,
  STRIPE_REQUEST_TIMEOUT_MS,
} from '../constants/stripe.constants';
import { StripeCheckoutApi } from '../contracts/stripe-checkout.contract';
import type {
  StripeRefundState,
  StripeSessionLink,
  StripeSessionState,
} from '../types/stripe.types';

@Injectable()
export class StripeCheckoutClient extends StripeCheckoutApi {
  private readonly stripe: Stripe;

  constructor(config: ConfigService) {
    super();
    this.stripe = new Stripe(config.getOrThrow<string>(ENV_KEYS.STRIPE_SECRET_KEY), {
      timeout: STRIPE_REQUEST_TIMEOUT_MS,
    });
  }

  createSession(params: Stripe.Checkout.SessionCreateParams): Promise<StripeSessionLink> {
    return this.stripe.checkout.sessions.create(params);
  }

  async expireSession(sessionId: string): Promise<void> {
    await this.stripe.checkout.sessions.expire(sessionId);
  }

  retrieveSession(sessionId: string): Promise<StripeSessionState> {
    return this.stripe.checkout.sessions.retrieve(sessionId);
  }

  createRefund(paymentIntent: string, idempotencyKey: string): Promise<StripeRefundState> {
    return this.stripe.refunds.create({ payment_intent: paymentIntent }, { idempotencyKey });
  }

  retrieveRefund(refundId: string): Promise<StripeRefundState> {
    return this.stripe.refunds.retrieve(refundId);
  }

  async listRefunds(paymentIntent: string): Promise<StripeRefundState[]> {
    const collected: StripeRefundState[] = [];
    let startingAfter: string | undefined;

    for (let page = 0; page < STRIPE_REFUND_LIST_MAX_PAGES; page += 1) {
      const response = await this.stripe.refunds.list({
        payment_intent: paymentIntent,
        limit: STRIPE_REFUND_LIST_LIMIT,
        ...(startingAfter ? { starting_after: startingAfter } : {}),
      });
      collected.push(...response.data);

      if (!response.has_more) {
        return collected;
      }

      const lastId = response.data[response.data.length - 1]?.id;

      if (!lastId) {
        break;
      }

      startingAfter = lastId;
    }

    throw new Error(STRIPE_REFUND_LIST_TRUNCATED_ERROR);
  }
}
