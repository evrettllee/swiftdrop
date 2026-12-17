import { and, eq, inArray, isNull, notInArray, or, sql } from 'drizzle-orm';
import { PAYMENT_FIELD_LENGTH } from '@/common/constants/field-lengths.constants';
import { PAYMENT_REFUND_STATUS } from '@/common/enums/payment-refund-status.enum';
import { PAYMENT_STATUS } from '@/common/enums/payment-status.enum';
import type { Transaction } from '@/database/database.module';
import { payments } from '@/database/schema';
import {
  PAYMENT_RECONCILIATION_INTERVAL_MS,
  REFUND_FAILURE_CODES,
} from '../constants/payments.constants';
import type { GatewayRefund } from '../types/payments.types';
import type { PersistRefundResult } from './refund-persistence';

const TERMINAL_STATUSES = [
  PAYMENT_REFUND_STATUS.SUCCEEDED,
  PAYMENT_REFUND_STATUS.FAILED,
  PAYMENT_REFUND_STATUS.CANCELED,
] as const;

const NOOP = {
  notification: null,
  failureCode: null,
  failureSummary: null,
  discrepancySummary: null,
} as const;

export async function persistNonSucceededRefundInTx(
  tx: Transaction,
  paymentId: number,
  refund: GatewayRefund,
  options: { now: Date; eventCreatedAt?: Date },
): Promise<PersistRefundResult> {
  const status = refund.status;

  if (
    status === PAYMENT_REFUND_STATUS.PENDING ||
    status === PAYMENT_REFUND_STATUS.REQUIRES_ACTION
  ) {
    return persistWaitingRefund(tx, paymentId, refund, status, options);
  }

  if (status === PAYMENT_REFUND_STATUS.FAILED || status === PAYMENT_REFUND_STATUS.CANCELED) {
    return persistTerminalFailureRefund(tx, paymentId, refund, status, options);
  }

  await tx
    .update(payments)
    .set({
      stripeRefundId: refund.refundId,
      refundLastCheckedAt: options.now,
      refundNextRetryAt: new Date(options.now.getTime() + PAYMENT_RECONCILIATION_INTERVAL_MS),
      refundFailureCode: REFUND_FAILURE_CODES.UNKNOWN_REFUND_STATUS,
    })
    .where(
      and(
        eq(payments.paymentId, paymentId),
        eq(payments.status, PAYMENT_STATUS.PAID),
        eq(payments.refundRequiresReview, false),
        or(
          isNull(payments.refundStatus),
          notInArray(payments.refundStatus, [
            PAYMENT_REFUND_STATUS.SUCCEEDED,
            PAYMENT_REFUND_STATUS.FAILED,
            PAYMENT_REFUND_STATUS.CANCELED,
          ]),
        ),
      ),
    );

  return { outcome: 'pending', ...NOOP };
}

async function persistWaitingRefund(
  tx: Transaction,
  paymentId: number,
  refund: GatewayRefund,
  status: typeof PAYMENT_REFUND_STATUS.PENDING | typeof PAYMENT_REFUND_STATUS.REQUIRES_ACTION,
  options: { now: Date; eventCreatedAt?: Date },
): Promise<PersistRefundResult> {
  const failureCode =
    status === PAYMENT_REFUND_STATUS.REQUIRES_ACTION ? refund.nextActionType : refund.pendingReason;

  await tx
    .update(payments)
    .set({
      stripeRefundId: refund.refundId,
      refundStatus: status,
      refundInitiatedAt: sql`coalesce(${payments.refundInitiatedAt}, ${refund.createdAt ?? options.now})`,
      refundLastCheckedAt: options.now,
      refundNextRetryAt: new Date(options.now.getTime() + PAYMENT_RECONCILIATION_INTERVAL_MS),
      refundFailureCode: failureCode,
      refundFailureMessage: null,
      refundRequiresReview: false,
      refundEventAt: options.eventCreatedAt ?? refund.createdAt ?? options.now,
    })
    .where(
      and(
        eq(payments.paymentId, paymentId),
        eq(payments.status, PAYMENT_STATUS.PAID),
        eq(payments.refundRequiresReview, false),
        or(
          isNull(payments.refundStatus),
          notInArray(payments.refundStatus, [...TERMINAL_STATUSES]),
        ),
      ),
    );

  return {
    outcome: status === PAYMENT_REFUND_STATUS.REQUIRES_ACTION ? 'requires_action' : 'pending',
    ...NOOP,
  };
}

async function persistTerminalFailureRefund(
  tx: Transaction,
  paymentId: number,
  refund: GatewayRefund,
  status: typeof PAYMENT_REFUND_STATUS.FAILED | typeof PAYMENT_REFUND_STATUS.CANCELED,
  options: { now: Date; eventCreatedAt?: Date },
): Promise<PersistRefundResult> {
  const code =
    refund.failureReason ??
    (status === PAYMENT_REFUND_STATUS.CANCELED ? REFUND_FAILURE_CODES.CANCELED : status);
  const [updated] = await tx
    .update(payments)
    .set({
      status: PAYMENT_STATUS.PAID,
      refundedAt: null,
      stripeRefundId: refund.refundId,
      refundStatus: status,
      refundInitiatedAt: sql`coalesce(${payments.refundInitiatedAt}, ${refund.createdAt ?? options.now})`,
      refundLastCheckedAt: options.now,
      refundNextRetryAt: null,
      refundFailureCode: code,
      refundFailureMessage: code.slice(0, PAYMENT_FIELD_LENGTH.REFUND_FAILURE_MESSAGE),
      refundRequiresReview: true,
      refundEventAt: options.eventCreatedAt ?? refund.createdAt ?? options.now,
    })
    .where(
      and(
        eq(payments.paymentId, paymentId),
        inArray(payments.status, [PAYMENT_STATUS.PAID, PAYMENT_STATUS.REFUNDED]),
      ),
    )
    .returning({ paymentId: payments.paymentId });

  return {
    outcome: 'failed',
    notification: null,
    failureCode: updated ? code : null,
    failureSummary: updated ? `payment=${paymentId} status=${status} reason=${code}` : null,
    discrepancySummary: null,
  };
}
