import type {
  CheckoutSession,
  CheckoutSessionInput,
  CheckoutSessionState,
  GatewayRefund,
  PaymentEvent,
  SessionExpireResult,
} from '../types/payments.types';

export abstract class PaymentGateway {
  abstract createCheckoutSession(input: CheckoutSessionInput): Promise<CheckoutSession>;

  abstract expireCheckoutSession(sessionId: string): Promise<SessionExpireResult>;

  abstract getCheckoutSession(sessionId: string): Promise<CheckoutSessionState>;

  abstract refund(paymentRef: string): Promise<GatewayRefund>;

  abstract getRefund(refundId: string): Promise<GatewayRefund>;

  abstract listRefunds(paymentRef: string): Promise<GatewayRefund[]>;

  abstract parseWebhook(rawBody: Buffer, signature: string): PaymentEvent | null;
}
