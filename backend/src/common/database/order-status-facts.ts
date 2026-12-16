import { sql } from 'drizzle-orm';
import { orders } from '@/database/schema';
import { ORDER_STATUS, type OrderStatus } from '@/common/enums/order-status.enum';

export function buildOrderFacts({
  to,
  firstAssignmentAuto,
  paidAt,
  now,
}: {
  to: OrderStatus;
  firstAssignmentAuto?: boolean;
  paidAt?: Date;
  now?: Date;
}) {
  const paid =
    to === ORDER_STATUS.AWAITING_CONFIRMATION ||
    (to === ORDER_STATUS.CANCELLED && paidAt !== undefined)
      ? { paidAt: sql`coalesce(${orders.paidAt}, ${paidAt ?? now ?? sql`now()`})` }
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
