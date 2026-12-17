import { and, asc, inArray, isNotNull, isNull, lte } from 'drizzle-orm';
import {
  MANUAL_ASSIGNMENT_DEADLINE_MS,
  MODERATION_DEADLINE_MS,
  MODERATION_EXPIRATION_REASON,
  PAID_ORDER_EXPIRATION_REASON,
} from '@/common/constants/orders.constants';
import { ORDER_STATUS, type OrderStatus } from '@/common/enums/order-status.enum';
import type { Database } from '@/database/database.module';
import { orders } from '@/database/schema';
import {
  PAID_ORDER_EXPIRABLE_STATUSES,
  PAID_ORDER_EXPIRATION_BATCH_SIZE,
} from '../constants/orders.constants';

export type ExpirationPolicy = {
  statuses: readonly OrderStatus[];
  deadlineMs: number;
  comment: string;
  revokeOffers: boolean;
};

export const EXPIRATION_POLICIES: readonly ExpirationPolicy[] = [
  {
    statuses: [ORDER_STATUS.AWAITING_CONFIRMATION],
    deadlineMs: MODERATION_DEADLINE_MS,
    comment: MODERATION_EXPIRATION_REASON,
    revokeOffers: false,
  },
  {
    statuses: PAID_ORDER_EXPIRABLE_STATUSES,
    deadlineMs: MANUAL_ASSIGNMENT_DEADLINE_MS,
    comment: PAID_ORDER_EXPIRATION_REASON,
    revokeOffers: true,
  },
];

export async function findExpiredCandidateIds(
  db: Database,
  now: Date,
  policy: ExpirationPolicy,
): Promise<number[]> {
  const deadline = new Date(now.getTime() - policy.deadlineMs);
  const rows = await db
    .select({ orderId: orders.orderId })
    .from(orders)
    .where(
      and(
        inArray(orders.status, [...policy.statuses]),
        isNull(orders.courierId),
        isNotNull(orders.paidAt),
        lte(orders.paidAt, deadline),
      ),
    )
    .orderBy(asc(orders.paidAt), asc(orders.orderId))
    .limit(PAID_ORDER_EXPIRATION_BATCH_SIZE);

  return rows.map((row) => row.orderId);
}
