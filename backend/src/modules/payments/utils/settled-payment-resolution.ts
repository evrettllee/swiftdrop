import { and, asc, eq, inArray, sql } from 'drizzle-orm';
import { ROW_LOCK_UPDATE, SINGLE_ROW_LIMIT } from '@/common/constants/database.constants';
import { PAYMENT_STATUS } from '@/common/enums/payment-status.enum';
import type { Database, Transaction } from '@/database/database.module';
import { orders, payments } from '@/database/schema';

export type SettlementCandidateRow = {
  paymentId: number;
  status: string;
  paidAt: Date | null;
  refundRequiresReview?: boolean;
};

export function resolveUniqueHistoricalSettlementId(
  orderPaidAt: Date | null,
  rows: readonly SettlementCandidateRow[],
): number | null {
  const settled = rows.filter(
    (row) => row.status === PAYMENT_STATUS.PAID || row.status === PAYMENT_STATUS.REFUNDED,
  );

  if (settled.length === 1) {
    return settled[0].paymentId;
  }

  if (orderPaidAt === null) {
    return null;
  }

  const matched = settled.filter(
    (row) => row.paidAt !== null && row.paidAt.getTime() === orderPaidAt.getTime(),
  );

  return matched.length === 1 ? matched[0].paymentId : null;
}

export async function persistResolvedSettledPaymentIdInTx(
  tx: Transaction,
  orderId: number,
  resolvedPaymentId: number,
): Promise<number> {
  const [updated] = await tx
    .update(orders)
    .set({ settledPaymentId: sql`coalesce(${orders.settledPaymentId}, ${resolvedPaymentId})` })
    .where(eq(orders.orderId, orderId))
    .returning({ settledPaymentId: orders.settledPaymentId });

  return updated?.settledPaymentId ?? resolvedPaymentId;
}

export async function resolveHistoricalOrderSettlementInTx(
  tx: Transaction,
  orderId: number,
): Promise<{
  settledPaymentId: number | null;
  settledRows: {
    paymentId: number;
    status: string;
    paidAt: Date | null;
    refundRequiresReview: boolean;
  }[];
}> {
  const [order] = await tx
    .select({ settledPaymentId: orders.settledPaymentId, paidAt: orders.paidAt })
    .from(orders)
    .where(eq(orders.orderId, orderId))
    .limit(SINGLE_ROW_LIMIT)
    .for(ROW_LOCK_UPDATE);
  const settledRows = await tx
    .select({
      paymentId: payments.paymentId,
      status: payments.status,
      paidAt: payments.paidAt,
      refundRequiresReview: payments.refundRequiresReview,
    })
    .from(payments)
    .where(
      and(
        eq(payments.orderId, orderId),
        inArray(payments.status, [PAYMENT_STATUS.PAID, PAYMENT_STATUS.REFUNDED]),
      ),
    )
    .orderBy(asc(payments.paymentId))
    .for(ROW_LOCK_UPDATE);

  if (!order) {
    return { settledPaymentId: null, settledRows };
  }

  if (order.settledPaymentId !== null) {
    return { settledPaymentId: order.settledPaymentId, settledRows };
  }

  const resolved = resolveUniqueHistoricalSettlementId(order.paidAt, settledRows);

  if (resolved === null) {
    return { settledPaymentId: null, settledRows };
  }

  const persisted = await persistResolvedSettledPaymentIdInTx(tx, orderId, resolved);

  return { settledPaymentId: persisted, settledRows };
}

export function resolveHistoricalOrderSettlement(db: Database, orderId: number) {
  return db.transaction((tx) => resolveHistoricalOrderSettlementInTx(tx, orderId));
}

async function escalateAmbiguousOrderRows(
  escalate: (paymentId: number, code: string, message: string) => Promise<void>,
  orderId: number,
  ambiguousCode: string,
  settledRows: readonly { paymentId: number; status: string; refundRequiresReview: boolean }[],
): Promise<void> {
  const message = `${ambiguousCode}:order=${orderId}`;

  for (const row of settledRows) {
    if (row.status === PAYMENT_STATUS.PAID && !row.refundRequiresReview) {
      await escalate(row.paymentId, ambiguousCode, message);
    }
  }
}

export async function resolveOrEscalateExcessPayments(
  db: Database,
  orderId: number,
  escalate: (paymentId: number, code: string, message: string) => Promise<void>,
  ambiguousCode: string,
): Promise<number[] | null> {
  const { settledPaymentId, settledRows } = await resolveHistoricalOrderSettlement(db, orderId);

  if (settledPaymentId === null) {
    if (settledRows.length <= 1) {
      return [];
    }
    await escalateAmbiguousOrderRows(escalate, orderId, ambiguousCode, settledRows);
    return null;
  }

  return settledRows
    .filter((item) => item.status === PAYMENT_STATUS.PAID && item.paymentId !== settledPaymentId)
    .map((item) => item.paymentId);
}
