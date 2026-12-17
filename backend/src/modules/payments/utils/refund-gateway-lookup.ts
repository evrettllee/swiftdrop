import { and, asc, eq } from 'drizzle-orm';
import { SINGLE_ROW_LIMIT } from '@/common/constants/database.constants';
import type { OrderTransaction } from '@/common/database/order-status-transition';
import { PAYMENT_STATUS } from '@/common/enums/payment-status.enum';
import type { Database } from '@/database/database.module';
import { payments } from '@/database/schema';
import { PaymentGateway } from '../contracts/payment-gateway.contract';
import type { GatewayRefund, RefundProcessingOutcome } from '../types/payments.types';
import type { PaymentRefundTrackingService } from '../services/payment-refund-tracking.service';
import { selectExistingRefund } from './refund-validation';

export function loadRefundTargetPayment(
  db: Database,
  paymentId: number,
  orderTx?: OrderTransaction,
) {
  return (orderTx?.tx ?? db)
    .select({
      paymentId: payments.paymentId,
      status: payments.status,
      amountUsd: payments.amountUsd,
      stripePaymentId: payments.stripePaymentId,
      stripeRefundId: payments.stripeRefundId,
      refundStatus: payments.refundStatus,
      refundInitiatedAt: payments.refundInitiatedAt,
      refundLastCheckedAt: payments.refundLastCheckedAt,
      refundRequiresReview: payments.refundRequiresReview,
    })
    .from(payments)
    .where(eq(payments.paymentId, paymentId))
    .limit(SINGLE_ROW_LIMIT)
    .then((rows) => rows[0]);
}

export async function loadOrderPaidPaymentIds(
  db: Database,
  orderId: number,
  orderTx?: OrderTransaction,
): Promise<number[]> {
  const rows = await (orderTx?.tx ?? db)
    .select({ paymentId: payments.paymentId })
    .from(payments)
    .where(and(eq(payments.orderId, orderId), eq(payments.status, PAYMENT_STATUS.PAID)))
    .orderBy(asc(payments.paymentId));

  return rows.map((row) => row.paymentId);
}

export type RefundLookupTarget = {
  paymentId: number;
  amountUsd: string;
  stripePaymentId: string | null;
  stripeRefundId: string | null;
  refundInitiatedAt: Date | null;
};

export type RefundLookupOptions = {
  orderTx?: OrderTransaction;
  checkExistingRefunds?: boolean;
  allowCreateRefund?: boolean;
  throwOnTransientFailure?: boolean;
  expectedClaimAt?: Date;
  now: Date;
};

export type RefundLookupResult =
  { kind: 'refund'; refund: GatewayRefund } | { kind: 'done'; outcome: RefundProcessingOutcome };

async function inspectExistingRefund(
  gateway: PaymentGateway,
  tracking: PaymentRefundTrackingService,
  payment: RefundLookupTarget,
  paymentRef: string,
  options: RefundLookupOptions,
): Promise<RefundLookupResult | null> {
  if (payment.refundInitiatedAt === null && !options.checkExistingRefunds) {
    return null;
  }

  const inspected = selectExistingRefund(payment, await gateway.listRefunds(paymentRef));

  if (inspected.kind === 'discrepancy') {
    await tracking.escalateDiscrepancy(
      payment.paymentId,
      inspected.code,
      inspected.message,
      options.now,
      options.orderTx?.tx,
      options.expectedClaimAt,
    );
    return { kind: 'done', outcome: 'failed' };
  }

  return inspected.kind === 'found' ? { kind: 'refund', refund: inspected.refund } : null;
}

export async function resolveGatewayRefund(
  gateway: PaymentGateway,
  tracking: PaymentRefundTrackingService,
  payment: RefundLookupTarget,
  paymentRef: string,
  options: RefundLookupOptions,
): Promise<RefundLookupResult> {
  try {
    if (payment.stripeRefundId) {
      return { kind: 'refund', refund: await gateway.getRefund(payment.stripeRefundId) };
    }

    const existing = await inspectExistingRefund(gateway, tracking, payment, paymentRef, options);

    if (existing) {
      return existing;
    }

    if (options.allowCreateRefund === false) {
      return { kind: 'done', outcome: 'skipped' };
    }

    if (!options.orderTx) {
      const allowed = await tracking.markInitiationAttempted(payment.paymentId, options.now, {
        expectedClaimAt: options.expectedClaimAt,
        requireEligibleForNewRefund: options.expectedClaimAt !== undefined,
        requireFreshInitiation:
          payment.refundInitiatedAt === null && options.expectedClaimAt === undefined,
      });

      if (!allowed) {
        return { kind: 'done', outcome: 'skipped' };
      }
    }

    return { kind: 'refund', refund: await gateway.refund(paymentRef) };
  } catch (error) {
    if (!options.orderTx) {
      await tracking.recordTransientFailure(
        payment.paymentId,
        options.now,
        options.expectedClaimAt,
      );
    }

    if (options.throwOnTransientFailure !== false) {
      throw error;
    }

    return { kind: 'done', outcome: 'failed' };
  }
}
