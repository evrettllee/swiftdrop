import { NotFoundException } from '@nestjs/common';
import { and, eq, inArray, isNull, or } from 'drizzle-orm';
import { ROW_LOCK_UPDATE, SINGLE_ROW_LIMIT } from '@/common/constants/database.constants';
import { ORDER_NOT_FOUND_MESSAGE } from '@/common/constants/orders.constants';
import type { OrderTransaction } from '@/common/database/order-status-transition';
import { ORDER_STATUS } from '@/common/enums/order-status.enum';
import { PAYMENT_REFUND_STATUS } from '@/common/enums/payment-refund-status.enum';
import { PAYMENT_STATUS } from '@/common/enums/payment-status.enum';
import { isModerationExpired } from '@/common/utils/order-assignment-deadline';
import { orders, payments } from '@/database/schema';
import {
  MANAGER_MODERATION_MESSAGES,
  MODERATION_DEADLINE_EXPIRED_CODE,
} from '../constants/manager-moderation.constants';
import { conflict } from './assignable-order';

export async function lockModeratableOrder(
  orderTx: OrderTransaction,
  orderId: number,
  statusCode: string,
  statusMessage: string,
  explicitNow?: Date,
): Promise<{ paidAt: Date; checkNow: Date }> {
  const [order] = await orderTx.tx
    .select({ status: orders.status, paidAt: orders.paidAt })
    .from(orders)
    .where(eq(orders.orderId, orderId))
    .limit(SINGLE_ROW_LIMIT)
    .for(ROW_LOCK_UPDATE);

  if (!order) {
    throw new NotFoundException(ORDER_NOT_FOUND_MESSAGE);
  }

  const checkNow = explicitNow ?? new Date();

  if (order.status !== ORDER_STATUS.AWAITING_CONFIRMATION) {
    throw conflict(statusCode, statusMessage);
  }

  if (order.paidAt === null) {
    throw conflict(statusCode, MANAGER_MODERATION_MESSAGES.PAYMENT_REQUIRED);
  }

  if (isModerationExpired(order.paidAt, checkNow)) {
    throw conflict(
      MODERATION_DEADLINE_EXPIRED_CODE,
      MANAGER_MODERATION_MESSAGES.MODERATION_DEADLINE_EXPIRED,
    );
  }

  return { paidAt: order.paidAt, checkNow };
}

export async function hasActivePaidPayment(
  tx: OrderTransaction['tx'],
  orderId: number,
): Promise<boolean> {
  const [paid] = await tx
    .select({ paymentId: payments.paymentId })
    .from(payments)
    .where(
      and(
        eq(payments.orderId, orderId),
        eq(payments.status, PAYMENT_STATUS.PAID),
        or(
          isNull(payments.refundStatus),
          inArray(payments.refundStatus, [
            PAYMENT_REFUND_STATUS.FAILED,
            PAYMENT_REFUND_STATUS.CANCELED,
          ]),
        ),
      ),
    )
    .limit(SINGLE_ROW_LIMIT);

  return Boolean(paid);
}
