import {
  and,
  asc,
  eq,
  exists,
  gt,
  inArray,
  isNotNull,
  isNull,
  lte,
  ne,
  or,
  sql,
} from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { ORDER_STATUS, type OrderStatus } from '@/common/enums/order-status.enum';
import { PAYMENT_REFUND_STATUS } from '@/common/enums/payment-refund-status.enum';
import { PAYMENT_STATUS, type PaymentStatus } from '@/common/enums/payment-status.enum';
import type { Database } from '@/database/database.module';
import { orders, payments } from '@/database/schema';
import {
  PAYMENT_RECONCILIATION_BATCH_SIZE,
  REFUND_FAILURE_CODES,
} from '../constants/payments.constants';

export type ReconcileCandidate = {
  paymentId: number;
  orderId: number;
  amountUsd: string;
  checkoutSessionId: string;
  status: PaymentStatus;
  orderStatus: OrderStatus;
  isDuplicatePaid: boolean;
  ambiguousSettlement?: boolean;
};

export type ClaimedReconcileCandidate = ReconcileCandidate & {
  claimAt: Date;
};

const otherSettledAlias = alias(payments, 'other_settled_payments');

function hasDuplicateOrUnresolvedPaidSql() {
  return or(
    and(isNotNull(orders.settledPaymentId), ne(payments.paymentId, orders.settledPaymentId)),
    and(
      isNull(orders.settledPaymentId),
      exists(
        sql`(select 1 from ${payments} as ${otherSettledAlias} where ${otherSettledAlias.orderId} = ${payments.orderId} and ${otherSettledAlias.paymentId} <> ${payments.paymentId} and ${otherSettledAlias.status} in (${PAYMENT_STATUS.PAID}, ${PAYMENT_STATUS.REFUNDED}))`,
      ),
    ),
  );
}

function buildEligibleWhere(now: Date, ignoreRetrySchedule: boolean, afterPaymentId?: number) {
  const retryWindow = ignoreRetrySchedule
    ? undefined
    : or(isNull(payments.refundNextRetryAt), lte(payments.refundNextRetryAt, now));
  const pendingCancelled = and(
    eq(payments.status, PAYMENT_STATUS.PENDING),
    inArray(orders.status, [ORDER_STATUS.CANCELLED, ORDER_STATUS.REJECTED]),
    retryWindow,
  );
  const paidEligible = and(
    eq(payments.status, PAYMENT_STATUS.PAID),
    or(
      eq(payments.refundRequiresReview, false),
      and(
        inArray(orders.status, [ORDER_STATUS.CANCELLED, ORDER_STATUS.REJECTED]),
        eq(payments.refundFailureCode, REFUND_FAILURE_CODES.AMBIGUOUS_SETTLEMENT),
        or(
          isNull(payments.refundStatus),
          inArray(payments.refundStatus, [
            PAYMENT_REFUND_STATUS.PENDING,
            PAYMENT_REFUND_STATUS.REQUIRES_ACTION,
          ]),
        ),
      ),
    ),
    retryWindow,
    or(
      inArray(orders.status, [ORDER_STATUS.CANCELLED, ORDER_STATUS.REJECTED]),
      inArray(payments.refundStatus, [
        PAYMENT_REFUND_STATUS.PENDING,
        PAYMENT_REFUND_STATUS.REQUIRES_ACTION,
      ]),
      isNotNull(payments.refundInitiatedAt),
      hasDuplicateOrUnresolvedPaidSql(),
    ),
  );
  const base = or(pendingCancelled, paidEligible);

  return afterPaymentId === undefined ? base : and(base, gt(payments.paymentId, afterPaymentId));
}

export async function fetchScheduledReconciliationIds(
  db: Database,
  now: Date,
  batchSize: number = PAYMENT_RECONCILIATION_BATCH_SIZE,
): Promise<number[]> {
  const rows = await db
    .select({ paymentId: payments.paymentId })
    .from(payments)
    .innerJoin(orders, eq(orders.orderId, payments.orderId))
    .where(buildEligibleWhere(now, false))
    .orderBy(
      sql`coalesce(${payments.refundNextRetryAt}, ${payments.createdAt})`,
      asc(payments.paymentId),
    )
    .limit(batchSize);

  return rows.map((row) => row.paymentId);
}

export async function fetchManualReconciliationIds(
  db: Database,
  afterPaymentId: number,
  now: Date = new Date(),
  batchSize: number = PAYMENT_RECONCILIATION_BATCH_SIZE,
): Promise<number[]> {
  const rows = await db
    .select({ paymentId: payments.paymentId })
    .from(payments)
    .innerJoin(orders, eq(orders.orderId, payments.orderId))
    .where(buildEligibleWhere(now, true, afterPaymentId))
    .orderBy(asc(payments.paymentId))
    .limit(batchSize);

  return rows.map((row) => row.paymentId);
}
