import { eq } from 'drizzle-orm';
import { ORDER_STATUS } from '@/common/enums/order-status.enum';
import { PAYMENT_STATUS } from '@/common/enums/payment-status.enum';
import type { Database } from '@/database/database.module';
import { orders } from '@/database/schema';
import { recordConfirmation, recordPayment } from './assignment';
import { setOrderStatus } from './orders';
import { insertPayment, PAYMENT_REF } from './payments';

export async function markPaidUnconfirmedOrder(
  db: Database,
  orderId: number,
  paidAt: Date,
): Promise<number> {
  await recordPayment(db, orderId, paidAt);

  const paymentId = await insertPayment(db, orderId, {
    status: PAYMENT_STATUS.PAID,
    stripePaymentId: `${PAYMENT_REF}_${orderId}`,
    paidAt,
  });
  await db.update(orders).set({ settledPaymentId: paymentId }).where(eq(orders.orderId, orderId));

  return paymentId;
}

export async function markPaidConfirmedOrder(
  db: Database,
  orderId: number,
  paidAt: Date,
  confirmedAt: Date = paidAt,
): Promise<number> {
  await recordPayment(db, orderId, paidAt);
  await setOrderStatus(db, orderId, ORDER_STATUS.CONFIRMED);
  await recordConfirmation(db, orderId, confirmedAt);

  const paymentId = await insertPayment(db, orderId, {
    status: PAYMENT_STATUS.PAID,
    stripePaymentId: `${PAYMENT_REF}_${orderId}`,
    paidAt,
  });
  await db.update(orders).set({ settledPaymentId: paymentId }).where(eq(orders.orderId, orderId));

  return paymentId;
}
