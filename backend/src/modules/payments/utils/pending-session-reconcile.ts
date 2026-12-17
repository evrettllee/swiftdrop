import type { Logger } from '@nestjs/common';
import type { OrderTransaction } from '@/common/database/order-status-transition';
import {
  CHECKOUT_SESSION_STATUS,
  PENDING_PAYMENT_OUTCOME,
  SESSION_EXPIRE_RESULT,
} from '../constants/payments.constants';
import type { PaymentGateway } from '../contracts/payment-gateway.contract';
import type { PaymentRefundService } from '../services/payment-refund.service';
import type { PaymentSettlementService } from '../services/payment-settlement.service';
import type {
  CheckoutSessionState,
  PendingPaymentOutcome,
  RefundProcessingOutcome,
} from '../types/payments.types';
import { toReconciledPaidDetails } from '../utils/paid-session';

export type PendingPaymentRecord = {
  paymentId: number;
  orderId: number;
  amountUsd: string;
  checkoutSessionId: string;
};

export type PendingReleaseResult = {
  pendingOutcome: PendingPaymentOutcome;
  refundEffect: RefundProcessingOutcome | null;
};

export async function expireCheckoutSessionSafely(
  gateway: PaymentGateway,
  logger: Logger,
  { paymentId, checkoutSessionId }: PendingPaymentRecord,
): Promise<boolean> {
  try {
    if (
      (await gateway.expireCheckoutSession(checkoutSessionId)) === SESSION_EXPIRE_RESULT.EXPIRED
    ) {
      return true;
    }
    logger.log(`Session of payment ${paymentId} is no longer open, its state is checked`);
  } catch {
    return false;
  }

  return false;
}

type ReconcileDeps = {
  gateway: PaymentGateway;
  settlement: PaymentSettlementService;
  refunds: PaymentRefundService;
  logger: Logger;
};

async function readCheckoutSessionSafely(
  gateway: PaymentGateway,
  checkoutSessionId: string,
): Promise<CheckoutSessionState | null> {
  try {
    return await gateway.getCheckoutSession(checkoutSessionId);
  } catch {
    return null;
  }
}

async function settleAndRefundPaidSession(
  deps: ReconcileDeps,
  payment: PendingPaymentRecord,
  session: CheckoutSessionState,
  orderTx?: OrderTransaction,
  now: Date = new Date(),
  expectedClaimAt?: Date,
): Promise<PendingReleaseResult> {
  const paidDetails = toReconciledPaidDetails(payment, session);

  if (!paidDetails) {
    deps.logger.warn(
      `Session of payment ${payment.paymentId} returned mismatched order or amount, leaving pending`,
    );
    return { pendingOutcome: PENDING_PAYMENT_OUTCOME.LEFT_PENDING, refundEffect: 'pending' };
  }

  deps.logger.warn(`Payment ${payment.paymentId} was paid for a cancelled order, refunding`);
  await deps.settlement.markPaid(paidDetails, orderTx?.tx);
  const refundOutcome = await deps.refunds.processRefund(payment.paymentId, {
    orderTx,
    checkExistingRefunds: true,
    throwOnTransientFailure: Boolean(orderTx),
    expectedClaimAt,
    now,
  });

  return {
    pendingOutcome:
      refundOutcome === 'refunded'
        ? PENDING_PAYMENT_OUTCOME.REFUNDED
        : PENDING_PAYMENT_OUTCOME.LEFT_PENDING,
    refundEffect: refundOutcome === 'skipped' ? 'pending' : refundOutcome,
  };
}

export async function reconcileClosedCheckoutSession(
  deps: ReconcileDeps,
  payment: PendingPaymentRecord,
  orderTx?: OrderTransaction,
  now: Date = new Date(),
  expectedClaimAt?: Date,
): Promise<PendingReleaseResult> {
  const session = await readCheckoutSessionSafely(deps.gateway, payment.checkoutSessionId);

  if (session?.status === CHECKOUT_SESSION_STATUS.EXPIRED) {
    await deps.settlement.markFailed(payment.checkoutSessionId, orderTx?.tx);
    deps.logger.log(`Session of payment ${payment.paymentId} has expired, the payment is failed`);
    return { pendingOutcome: PENDING_PAYMENT_OUTCOME.FAILED, refundEffect: null };
  }

  if (
    session?.status === CHECKOUT_SESSION_STATUS.COMPLETE &&
    session.isPaid &&
    session.paymentRef
  ) {
    return settleAndRefundPaidSession(deps, payment, session, orderTx, now, expectedClaimAt);
  }

  deps.logger.warn(
    `Session of payment ${payment.paymentId} was not closed, the webhook will settle it`,
  );
  return { pendingOutcome: PENDING_PAYMENT_OUTCOME.LEFT_PENDING, refundEffect: 'pending' };
}
