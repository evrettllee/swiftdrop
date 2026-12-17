import { eq } from 'drizzle-orm';
import { ORDER_STATUS, type OrderStatus } from '@/common/enums/order-status.enum';
import {
  PAYMENT_REFUND_STATUS,
  type PaymentRefundStatus,
} from '@/common/enums/payment-refund-status.enum';
import { PAYMENT_STATUS, type PaymentStatus } from '@/common/enums/payment-status.enum';
import type { Database, Transaction } from '@/database/database.module';
import { payments } from '@/database/schema';
import { PAYMENT_RECONCILIATION_CLAIM_LEASE_MS } from '../constants/payments.constants';
import { buildClaimPatch, isReleasableAmbiguousHold } from './ambiguous-review-release';
import { lockReconcileClaimContext } from './reconciliation-claim-context';
import type { ClaimedReconcileCandidate } from './reconciliation-queries';
import {
  persistResolvedSettledPaymentIdInTx,
  resolveUniqueHistoricalSettlementId,
} from './settled-payment-resolution';

const ACTIVE_WAIT: readonly PaymentRefundStatus[] = [
  PAYMENT_REFUND_STATUS.PENDING,
  PAYMENT_REFUND_STATUS.REQUIRES_ACTION,
];
const RECOVERABLE: readonly OrderStatus[] = [ORDER_STATUS.CANCELLED, ORDER_STATUS.REJECTED];

function isRowEligible(
  row: {
    status: PaymentStatus;
    refundStatus: PaymentRefundStatus | null;
    refundInitiatedAt: Date | null;
    refundNextRetryAt: Date | null;
    refundRequiresReview: boolean;
    refundFailureCode: string | null;
  },
  orderStatus: OrderStatus,
  isDuplicatePaid: boolean,
  now: Date,
  ignoreRetrySchedule: boolean,
): boolean {
  if (!ignoreRetrySchedule && row.refundNextRetryAt && row.refundNextRetryAt > now) {
    return false;
  }

  if (row.status === PAYMENT_STATUS.PENDING) {
    return RECOVERABLE.includes(orderStatus);
  }

  if (
    row.status !== PAYMENT_STATUS.PAID ||
    (row.refundRequiresReview && !isReleasableAmbiguousHold(row, orderStatus))
  ) {
    return false;
  }

  if (row.refundStatus !== null && !ACTIVE_WAIT.includes(row.refundStatus)) {
    return false;
  }

  return (
    RECOVERABLE.includes(orderStatus) ||
    (row.refundStatus !== null && ACTIVE_WAIT.includes(row.refundStatus)) ||
    row.refundInitiatedAt !== null ||
    isDuplicatePaid
  );
}

function isDuplicatePaidRow(
  settledId: number | null,
  rows: readonly { paymentId: number }[],
  paymentId: number,
): boolean {
  return (
    settledId !== null &&
    paymentId !== settledId &&
    rows.some((item) => item.paymentId === settledId)
  );
}

async function resolveClaimFlags(
  tx: Transaction,
  context: NonNullable<Awaited<ReturnType<typeof lockReconcileClaimContext>>>,
  row: { paymentId: number; orderId: number },
): Promise<{ isDuplicatePaid: boolean; ambiguousSettlement: boolean }> {
  let settledId = context.settledPaymentId;
  const settledRows = context.rows.filter(
    (item) => item.status === PAYMENT_STATUS.PAID || item.status === PAYMENT_STATUS.REFUNDED,
  );

  if (!RECOVERABLE.includes(context.orderStatus) && settledId === null && settledRows.length > 1) {
    const resolved = resolveUniqueHistoricalSettlementId(
      context.orderPaidAt,
      context.rows.map((item) => ({ ...item, paidAt: item.paidAt ?? null })),
    );
    if (resolved !== null) {
      settledId = await persistResolvedSettledPaymentIdInTx(tx, row.orderId, resolved);
    } else {
      return { isDuplicatePaid: false, ambiguousSettlement: true };
    }
  }

  return {
    isDuplicatePaid: isDuplicatePaidRow(settledId, context.rows, row.paymentId),
    ambiguousSettlement: false,
  };
}

export async function claimPaymentForReconciliation(
  db: Database,
  paymentId: number,
  options: { now: Date; ignoreRetrySchedule: boolean },
): Promise<ClaimedReconcileCandidate | null> {
  return db.transaction(async (tx) => {
    const context = await lockReconcileClaimContext(tx, paymentId);
    const row = context?.rows.find((item) => item.paymentId === paymentId);

    if (!context || !row) {
      return null;
    }

    const { isDuplicatePaid, ambiguousSettlement } = await resolveClaimFlags(tx, context, row);
    const canClaim =
      ambiguousSettlement ||
      isRowEligible(
        row,
        context.orderStatus,
        isDuplicatePaid,
        options.now,
        options.ignoreRetrySchedule,
      );

    if (!canClaim) {
      return null;
    }

    const claimAt =
      row.refundLastCheckedAt && row.refundLastCheckedAt.getTime() >= options.now.getTime()
        ? new Date(row.refundLastCheckedAt.getTime() + 1)
        : options.now;
    const leaseUntil = new Date(options.now.getTime() + PAYMENT_RECONCILIATION_CLAIM_LEASE_MS);

    await tx
      .update(payments)
      .set(
        buildClaimPatch(leaseUntil, claimAt, isReleasableAmbiguousHold(row, context.orderStatus)),
      )
      .where(eq(payments.paymentId, paymentId));

    return {
      paymentId: row.paymentId,
      orderId: row.orderId,
      amountUsd: row.amountUsd,
      checkoutSessionId: row.checkoutSessionId,
      status: row.status,
      orderStatus: context.orderStatus,
      isDuplicatePaid,
      ...(ambiguousSettlement ? { ambiguousSettlement: true } : {}),
      claimAt,
    };
  });
}
