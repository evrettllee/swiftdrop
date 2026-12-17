import { PAYMENT_STATUS } from '@/common/enums/payment-status.enum';
import { REFUND_FAILURE_CODES } from '@/modules/payments/constants/payments.constants';
import { resolveUniqueHistoricalSettlementId } from '@/modules/payments/utils/settled-payment-resolution';
import { PAYMENT_STATE } from '../constants/manager-orders.constants';
import type { ManagerOrderPayment } from '../dto/manager-order-details.dto';
import type { SettledPaymentRow } from './manager-order-related-queries';

function selectTargetPayment(
  rows: readonly SettledPaymentRow[],
  settledPaymentId: number | null,
  orderPaidAt: Date | null,
): SettledPaymentRow | undefined {
  const targetId =
    settledPaymentId ??
    (rows.length > 1
      ? resolveUniqueHistoricalSettlementId(orderPaidAt, rows)
      : (rows[0]?.paymentId ?? null));

  return targetId === null ? undefined : rows.find((row) => row.paymentId === targetId);
}

function mapPaymentRow(
  row: SettledPaymentRow,
  state: typeof PAYMENT_STATE.PAID | typeof PAYMENT_STATE.REFUNDED,
): ManagerOrderPayment {
  return {
    state,
    paidAt: row.paidAt,
    refundedAt: state === PAYMENT_STATE.REFUNDED ? row.refundedAt : null,
    refundStatus: row.refundStatus ?? null,
    refundRequiresReview: row.refundRequiresReview ?? false,
    refundFailureCode: row.refundFailureCode ?? null,
  };
}

export function toPayment(
  rows: readonly SettledPaymentRow[],
  settledPaymentId: number | null = null,
  orderPaidAt: Date | null = null,
): ManagerOrderPayment {
  const authoritative = selectTargetPayment(rows, settledPaymentId, orderPaidAt);

  if (authoritative) {
    return mapPaymentRow(
      authoritative,
      authoritative.status === PAYMENT_STATUS.PAID ? PAYMENT_STATE.PAID : PAYMENT_STATE.REFUNDED,
    );
  }

  if (rows.length > 1) {
    return {
      state: rows.every((row) => row.status === PAYMENT_STATUS.REFUNDED)
        ? PAYMENT_STATE.REFUNDED
        : PAYMENT_STATE.PAID,
      paidAt: orderPaidAt,
      refundedAt: null,
      refundStatus: null,
      refundRequiresReview: true,
      refundFailureCode:
        rows.find((row) => row.refundFailureCode !== null)?.refundFailureCode ??
        REFUND_FAILURE_CODES.AMBIGUOUS_SETTLEMENT,
    };
  }

  return {
    state: PAYMENT_STATE.UNPAID,
    paidAt: null,
    refundedAt: null,
    refundStatus: null,
    refundRequiresReview: false,
    refundFailureCode: null,
  };
}

export function isConfirmPaymentBlocked(
  rows: readonly SettledPaymentRow[],
  settledPaymentId: number | null = null,
  orderPaidAt: Date | null = null,
): boolean {
  const payment = toPayment(rows, settledPaymentId, orderPaidAt);

  if (
    payment.state !== PAYMENT_STATE.PAID ||
    payment.refundRequiresReview ||
    payment.refundStatus !== null
  ) {
    return true;
  }

  const target = selectTargetPayment(rows, settledPaymentId, orderPaidAt);

  return (target?.refundInitiatedAt ?? null) !== null;
}
