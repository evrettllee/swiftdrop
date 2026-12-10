import { PAYMENT_CURRENCY } from '../constants/payments.constants';
import type { CheckoutSessionState, PaidEvent } from '../types/payments.types';
import type { PaidPaymentDetails } from '../services/payment-settlement.service';
import { formatMinorAmount } from './payment-amount';

export function isValidPaymentCurrency(currency: string | null | undefined): boolean {
  return typeof currency === 'string' && currency.trim().toLowerCase() === PAYMENT_CURRENCY;
}

export function isValidPaymentMinorAmount(
  amountMinor: number | null | undefined,
): amountMinor is number {
  return typeof amountMinor === 'number' && Number.isInteger(amountMinor) && amountMinor >= 0;
}

export function toPaidSettlement(event: PaidEvent): PaidPaymentDetails {
  return {
    sessionId: event.sessionId,
    paymentRef: event.paymentRef,
    orderId: event.orderId,
    amountMinor: event.amountMinor,
    currency: event.currency,
  };
}

export function toReconciledPaidDetails(
  payment: { orderId: number; amountUsd: string; checkoutSessionId: string },
  session: CheckoutSessionState,
): PaidPaymentDetails | null {
  const currency = session.currency?.trim().toLowerCase() ?? null;
  const amountMinor = session.amountMinor;

  if (
    !session.paymentRef ||
    session.orderId !== payment.orderId ||
    !isValidPaymentCurrency(currency) ||
    !isValidPaymentMinorAmount(amountMinor) ||
    formatMinorAmount(amountMinor) !== payment.amountUsd ||
    currency === null
  ) {
    return null;
  }

  return {
    sessionId: payment.checkoutSessionId,
    paymentRef: session.paymentRef,
    orderId: payment.orderId,
    amountMinor,
    currency,
  };
}
