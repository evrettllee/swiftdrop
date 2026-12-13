import { ORDER_STATUS } from '@/common/enums/order-status.enum';
import { PAYMENT_STATUS } from '@/common/enums/payment-status.enum';
import type { Database } from '@/database/database.module';
import { recordConfirmation } from './assignment';
import { setOrderStatus } from './orders';
import { insertPayment, PAYMENT_REF } from './payments';

export async function markPaidConfirmedOrder(
  db: Database,
  orderId: number,
  paidAt: Date,
): Promise<number> {
  await setOrderStatus(db, orderId, ORDER_STATUS.CONFIRMED);
  await recordConfirmation(db, orderId, paidAt);

  return insertPayment(db, orderId, {
    status: PAYMENT_STATUS.PAID,
    stripePaymentId: `${PAYMENT_REF}_${orderId}`,
    paidAt,
  });
}
