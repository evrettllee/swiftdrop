import { sql } from 'drizzle-orm';
import { orders } from '@/database/schema';
import { ORDER_STATUS, type OrderStatus } from '@/common/enums/order-status.enum';

export function buildOrderFacts({
  to,
  firstAssignmentAuto,
  paidAt,
  settledPaymentId,
  now,
}: {
  to: OrderStatus;
  firstAssignmentAuto?: boolean;
  paidAt?: Date;
  settledPaymentId?: number;
  now?: Date;
}) {
  const isSettlement =
    to === ORDER_STATUS.AWAITING_CONFIRMATION ||
    (to === ORDER_STATUS.CANCELLED && paidAt !== undefined);
  const paid = isSettlement
    ? {
        paidAt: sql`coalesce(${orders.paidAt}, ${paidAt ?? now ?? sql`now()`})`,
        ...(settledPaymentId !== undefined
          ? { settledPaymentId: sql`coalesce(${orders.settledPaymentId}, ${settledPaymentId})` }
          : {}),
      }
    : {};
  const confirmed =
    to === ORDER_STATUS.CONFIRMED
      ? { confirmedAt: sql`coalesce(${orders.confirmedAt}, ${now ?? sql`now()`})` }
      : {};
  const firstAssignment =
    to === ORDER_STATUS.COURIER_ASSIGNED && firstAssignmentAuto !== undefined
      ? {
          firstAssignedAt: sql`coalesce(${orders.firstAssignedAt}, ${now ?? sql`now()`})`,
          firstAssignedAuto: sql`coalesce(${orders.firstAssignedAuto}, ${firstAssignmentAuto})`,
        }
      : {};

  return { ...paid, ...confirmed, ...firstAssignment };
}
