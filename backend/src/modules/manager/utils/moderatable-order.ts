import { NotFoundException } from '@nestjs/common';
import { asc, eq } from 'drizzle-orm';
import { ROW_LOCK_UPDATE, SINGLE_ROW_LIMIT } from '@/common/constants/database.constants';
import { ORDER_NOT_FOUND_MESSAGE } from '@/common/constants/orders.constants';
import type { OrderTransaction } from '@/common/database/order-status-transition';
import { ORDER_STATUS } from '@/common/enums/order-status.enum';
import { PAYMENT_STATUS } from '@/common/enums/payment-status.enum';
import { isModerationExpired } from '@/common/utils/order-assignment-deadline';
import { orders, payments } from '@/database/schema';
import {
  MANAGER_MODERATION_MESSAGES,
  MODERATION_DEADLINE_EXPIRED_CODE,
} from '../constants/manager-moderation.constants';
import { conflict } from './assignable-order';

export function assertModerationWithinWindow(paidAt: Date, explicitNow?: Date): Date {
  const checkNow = explicitNow ?? new Date();

  if (isModerationExpired(paidAt, checkNow)) {
    throw conflict(
      MODERATION_DEADLINE_EXPIRED_CODE,
      MANAGER_MODERATION_MESSAGES.MODERATION_DEADLINE_EXPIRED,
    );
  }

  return checkNow;
}

export async function lockModeratableOrder(
  orderTx: OrderTransaction,
  orderId: number,
  statusCode: string,
  statusMessage: string,
  explicitNow?: Date,
): Promise<{ paidAt: Date; settledPaymentId: number | null; checkNow: Date }> {
  const [order] = await orderTx.tx
    .select({
      status: orders.status,
      paidAt: orders.paidAt,
      settledPaymentId: orders.settledPaymentId,
    })
    .from(orders)
    .where(eq(orders.orderId, orderId))
    .limit(SINGLE_ROW_LIMIT)
    .for(ROW_LOCK_UPDATE);

  if (!order) {
    throw new NotFoundException(ORDER_NOT_FOUND_MESSAGE);
  }

  if (order.status !== ORDER_STATUS.AWAITING_CONFIRMATION) {
    throw conflict(statusCode, statusMessage);
  }

  if (order.paidAt === null) {
    throw conflict(statusCode, MANAGER_MODERATION_MESSAGES.PAYMENT_REQUIRED);
  }

  const checkNow = assertModerationWithinWindow(order.paidAt, explicitNow);

  return {
    paidAt: order.paidAt,
    settledPaymentId: order.settledPaymentId ?? null,
    checkNow,
  };
}

function isEligiblePrimaryPaidPayment(
  payment:
    | {
        status: string;
        refundStatus: string | null;
        refundInitiatedAt: Date | null;
        refundRequiresReview: boolean;
      }
    | undefined,
): boolean {
  return (
    payment !== undefined &&
    payment.status === PAYMENT_STATUS.PAID &&
    !payment.refundRequiresReview &&
    payment.refundInitiatedAt === null &&
    payment.refundStatus === null
  );
}

export async function hasActivePaidPayment(
  tx: OrderTransaction['tx'],
  orderId: number,
  settledPaymentId: number | null = null,
): Promise<boolean> {
  const rows = await tx
    .select({
      paymentId: payments.paymentId,
      status: payments.status,
      refundStatus: payments.refundStatus,
      refundInitiatedAt: payments.refundInitiatedAt,
      refundRequiresReview: payments.refundRequiresReview,
    })
    .from(payments)
    .where(eq(payments.orderId, orderId))
    .orderBy(asc(payments.paymentId))
    .for(ROW_LOCK_UPDATE);

  if (settledPaymentId !== null) {
    return isEligiblePrimaryPaidPayment(rows.find((row) => row.paymentId === settledPaymentId));
  }

  const settled = rows.filter(
    (row) => row.status === PAYMENT_STATUS.PAID || row.status === PAYMENT_STATUS.REFUNDED,
  );

  return settled.length === 1 && isEligiblePrimaryPaidPayment(settled[0]);
}
