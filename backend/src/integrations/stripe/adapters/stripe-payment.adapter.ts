import {
  BadRequestException,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Stripe from 'stripe';
import { SERVICE_FAILURE_CODE } from '@/common/constants/service-failure-codes.constants';
import { SERVICE_NAME } from '@/common/enums/service-name.enum';
import { describeError } from '@/common/utils/describe-error';
import { ENV_KEYS } from '@/config/env.constants';
import { PaymentGateway } from '@/modules/payments/contracts/payment-gateway.contract';
import {
  PAYMENTS_ERROR_MESSAGES,
  SESSION_EXPIRE_RESULT,
} from '@/modules/payments/constants/payments.constants';
import type {
  CheckoutSession,
  CheckoutSessionInput,
  CheckoutSessionState,
  GatewayRefund,
  PaymentEvent,
  SessionExpireResult,
} from '@/modules/payments/types/payments.types';
import { FAILURE_MESSAGES } from '@/modules/service-failures/constants/service-failures.constants';
import { ServiceFailuresService } from '@/modules/service-failures/services/service-failures.service';
import { STRIPE_REFUND_IDEMPOTENCY_PREFIX } from '../constants/stripe.constants';
import { StripeCheckoutApi } from '../contracts/stripe-checkout.contract';
import { mapStripeEvent, mapStripeSession } from '../mappers/stripe-event.mapper';
import { mapStripeRefund } from '../mappers/stripe-refund.mapper';
import {
  isAlreadyRefundedError,
  isNotOpenSessionError,
  stripeFailureOf,
} from '../utils/stripe-failure';
import { buildCheckoutSessionParams } from '../utils/stripe-session-params';

@Injectable()
export class StripePaymentAdapter extends PaymentGateway {
  private readonly logger = new Logger(StripePaymentAdapter.name);
  private readonly webhookSecret: string;

  constructor(
    private readonly client: StripeCheckoutApi,
    config: ConfigService,
    private readonly failures: ServiceFailuresService,
  ) {
    super();
    this.webhookSecret = config.getOrThrow<string>(ENV_KEYS.STRIPE_WEBHOOK_SECRET);
  }

  async createCheckoutSession(input: CheckoutSessionInput): Promise<CheckoutSession> {
    const session = await this.call(() =>
      this.client.createSession(buildCheckoutSessionParams(input)),
    );

    if (!session.url) {
      this.logger.error(`Stripe session ${session.id} has no payment page address`);
      void this.failures.record(
        SERVICE_NAME.STRIPE,
        SERVICE_FAILURE_CODE.stripe.API_ERROR,
        FAILURE_MESSAGES.NO_PAYMENT_PAGE,
      );
      throw new ServiceUnavailableException(PAYMENTS_ERROR_MESSAGES.GATEWAY_UNAVAILABLE);
    }

    return { sessionId: session.id, url: session.url };
  }

  async expireCheckoutSession(sessionId: string): Promise<SessionExpireResult> {
    let result: SessionExpireResult = SESSION_EXPIRE_RESULT.EXPIRED;

    try {
      await this.client.expireSession(sessionId);
    } catch (error) {
      if (!isNotOpenSessionError(error)) {
        throw this.unavailable(error);
      }

      result = SESSION_EXPIRE_RESULT.NOT_OPEN;
    }

    return result;
  }

  async getCheckoutSession(sessionId: string): Promise<CheckoutSessionState> {
    const session = await this.call(() => this.client.retrieveSession(sessionId));

    return mapStripeSession(session);
  }

  async refund(paymentRef: string): Promise<GatewayRefund> {
    try {
      const created = await this.client.createRefund(
        paymentRef,
        `${STRIPE_REFUND_IDEMPOTENCY_PREFIX}${paymentRef}`,
      );

      return mapStripeRefund(created);
    } catch (error) {
      if (isAlreadyRefundedError(error)) {
        const existing = await this.findSingleExistingRefund(paymentRef);

        if (existing) {
          return existing;
        }
      }

      throw this.unavailable(error);
    }
  }

  async getRefund(refundId: string): Promise<GatewayRefund> {
    const retrieved = await this.call(() => this.client.retrieveRefund(refundId));

    return mapStripeRefund(retrieved);
  }

  async listRefunds(paymentRef: string): Promise<GatewayRefund[]> {
    const refunds = await this.call(() => this.client.listRefunds(paymentRef));

    return refunds.map(mapStripeRefund);
  }

  parseWebhook(rawBody: Buffer, signature: string): PaymentEvent | null {
    let event: Stripe.Event;

    try {
      event = Stripe.webhooks.constructEvent(rawBody, signature, this.webhookSecret);
    } catch {
      this.logger.warn('Stripe webhook signature check failed');
      void this.failures.record(
        SERVICE_NAME.STRIPE,
        SERVICE_FAILURE_CODE.stripe.WEBHOOK_BAD_SIGNATURE,
        FAILURE_MESSAGES.BAD_SIGNATURE,
      );
      throw new BadRequestException(PAYMENTS_ERROR_MESSAGES.INVALID_SIGNATURE);
    }

    return mapStripeEvent(event);
  }

  private async findSingleExistingRefund(paymentRef: string): Promise<GatewayRefund | null> {
    const existing = await this.listRefunds(paymentRef);

    return existing.length === 1 ? existing[0] : null;
  }

  private async call<T>(request: () => Promise<T>): Promise<T> {
    try {
      return await request();
    } catch (error) {
      throw this.unavailable(error);
    }
  }

  private unavailable(error: unknown): ServiceUnavailableException {
    this.logger.error(`Stripe request failed: ${describeError(error)}`);
    const failure = stripeFailureOf(error);
    void this.failures.record(SERVICE_NAME.STRIPE, failure.code, failure.message);

    return new ServiceUnavailableException(PAYMENTS_ERROR_MESSAGES.GATEWAY_UNAVAILABLE);
  }
}
