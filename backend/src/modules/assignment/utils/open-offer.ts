import { ConflictException } from '@nestjs/common';
import { and, eq, gt, type SQL } from 'drizzle-orm';
import { ROW_LOCK_NO_KEY_UPDATE, SINGLE_ROW_LIMIT } from '@/common/constants/database.constants';
import { ORDER_OFFER_STATUS } from '@/common/enums/order-offer-status.enum';
import { ORDER_STATUS } from '@/common/enums/order-status.enum';
import { isManualAssignmentExpired } from '@/common/utils/order-assignment-deadline';
import type { Transaction } from '@/database/database.module';
import { orderOffers, orders } from '@/database/schema';
import { ASSIGNMENT_ERROR_MESSAGES } from '../constants/assignment.constants';

// An offer of the courier that can still be answered: pending and with time left.
export function openOfferOf(courierProfileId: number, now: Date): SQL | undefined {
  return and(
    eq(orderOffers.courierId, courierProfileId),
    eq(orderOffers.status, ORDER_OFFER_STATUS.PENDING),
    gt(orderOffers.expiresAt, now),
  );
}

export async function lockNonExpiredOfferOrder(
  tx: Transaction,
  orderId: number,
  explicitNow?: Date,
): Promise<Date> {
  const [lockedOrder] = await tx
    .select({
      orderId: orders.orderId,
      status: orders.status,
      paidAt: orders.paidAt,
      confirmedAt: orders.confirmedAt,
    })
    .from(orders)
    .where(eq(orders.orderId, orderId))
    .limit(SINGLE_ROW_LIMIT)
    .for(ROW_LOCK_NO_KEY_UPDATE);
  const checkNow = explicitNow ?? new Date();

  if (
    !lockedOrder ||
    lockedOrder.status !== ORDER_STATUS.CONFIRMED ||
    lockedOrder.paidAt === null ||
    lockedOrder.confirmedAt === null ||
    isManualAssignmentExpired(lockedOrder.paidAt, checkNow)
  ) {
    throw new ConflictException(ASSIGNMENT_ERROR_MESSAGES.ORDER_UNAVAILABLE);
  }

  return checkNow;
}
