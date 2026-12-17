import type Stripe from 'stripe';
import { MS_PER_SECOND } from '@/common/constants/time.constants';
import {
  PAYMENT_REFUND_STATUS_VALUES,
  type PaymentRefundStatus,
} from '@/common/enums/payment-refund-status.enum';
import { PAYMENT_EVENT } from '@/modules/payments/constants/payments.constants';
import type { GatewayRefund, RefundEvent } from '@/modules/payments/types/payments.types';
import type { StripeRefundState } from '../types/stripe.types';

const REFUND_STATUS_SET = new Set<string>(PAYMENT_REFUND_STATUS_VALUES);

function readRefundPaymentRef(refund: Pick<StripeRefundState, 'payment_intent'>): string | null {
  const paymentIntent = refund.payment_intent;

  return typeof paymentIntent === 'string' ? paymentIntent : (paymentIntent?.id ?? null);
}

function readRefundAmountMinor(amount: number | null | undefined): number | null {
  return typeof amount === 'number' && Number.isInteger(amount) && amount >= 0 ? amount : null;
}

function readRefundCurrency(currency: string | null | undefined): string | null {
  const trimmed = typeof currency === 'string' ? currency.trim().toLowerCase() : '';

  return trimmed.length > 0 ? trimmed : null;
}

function readRefundStatus(status: string | null | undefined): PaymentRefundStatus | null {
  if (typeof status !== 'string') {
    return null;
  }

  return REFUND_STATUS_SET.has(status) ? (status as PaymentRefundStatus) : null;
}

function readUnixSeconds(seconds: number | null | undefined): Date | null {
  return typeof seconds === 'number' && Number.isFinite(seconds) && seconds >= 0
    ? new Date(seconds * MS_PER_SECOND)
    : null;
}

function readOptionalText(value: string | null | undefined): string | null {
  const trimmed = typeof value === 'string' ? value.trim() : '';

  return trimmed.length > 0 ? trimmed : null;
}

export function mapStripeRefund(refund: StripeRefundState): GatewayRefund {
  return {
    refundId: refund.id,
    paymentRef: readRefundPaymentRef(refund),
    amountMinor: readRefundAmountMinor(refund.amount),
    currency: readRefundCurrency(refund.currency),
    status: readRefundStatus(refund.status),
    createdAt: readUnixSeconds(refund.created),
    failureReason: readOptionalText(refund.failure_reason),
    pendingReason: readOptionalText(refund.pending_reason),
    nextActionType: readOptionalText(refund.next_action?.type),
  };
}

export function toRefundEvent(
  eventType: string,
  eventCreated: number,
  refund: Stripe.Refund,
): RefundEvent | null {
  if (typeof refund.id !== 'string' || refund.id.trim().length === 0) {
    return null;
  }

  return {
    type: PAYMENT_EVENT.REFUND,
    eventType,
    eventCreatedAt: readUnixSeconds(eventCreated) ?? new Date(),
    refund: mapStripeRefund(refund),
  };
}
