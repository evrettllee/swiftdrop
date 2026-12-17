import type { PaymentRefundStatus } from '@/common/enums/payment-refund-status.enum';
import { PAYMENT_STATUS, type PaymentStatus } from '@/common/enums/payment-status.enum';
import { resolveUniqueHistoricalSettlementId } from '@/modules/payments/utils/settled-payment-resolution';
import type { OrderPaymentView } from '../types/orders.types';

export type ClientPaymentCandidate = {
  paymentId: number;
  status: PaymentStatus;
  amountUsd: string;
  paidAt: Date | null;
  refundStatus: PaymentRefundStatus | null;
  refundRequiresReview: boolean;
  refundedAt: Date | null;
};

function toView(row: ClientPaymentCandidate): OrderPaymentView {
  return {
    status: row.status,
    amountUsd: Number(row.amountUsd),
    refundStatus: row.refundStatus,
    refundRequiresReview: row.refundRequiresReview,
    refundedAt: row.refundedAt,
  };
}

export function selectClientOrderPaymentView(
  rows: readonly ClientPaymentCandidate[],
  settledPaymentId: number | null,
  orderPaidAt: Date | null,
): OrderPaymentView | null {
  if (rows.length === 0) {
    return null;
  }

  if (settledPaymentId !== null) {
    const authoritative = rows.find((row) => row.paymentId === settledPaymentId);
    if (authoritative) {
      return toView(authoritative);
    }
  }

  const settled = rows.filter(
    (row) => row.status === PAYMENT_STATUS.PAID || row.status === PAYMENT_STATUS.REFUNDED,
  );

  if (settled.length === 1) {
    return toView(settled[0]);
  }

  if (settled.length > 1) {
    const resolvedId = resolveUniqueHistoricalSettlementId(orderPaidAt, settled);
    const resolved =
      resolvedId === null ? undefined : settled.find((r) => r.paymentId === resolvedId);
    if (resolved) {
      return toView(resolved);
    }

    return {
      status: settled.some((r) => r.status === PAYMENT_STATUS.PAID)
        ? PAYMENT_STATUS.PAID
        : PAYMENT_STATUS.REFUNDED,
      amountUsd: Number(settled[0].amountUsd),
      refundStatus: null,
      refundRequiresReview: true,
      refundedAt: null,
    };
  }

  return toView(rows[0]);
}
