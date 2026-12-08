import { and, eq } from 'drizzle-orm';
import { SINGLE_ROW_LIMIT } from '@/common/constants/database.constants';
import type { Database, Transaction } from '@/database/database.module';
import { reviews } from '@/database/schema';

export type OrderReviewSummary = {
  reviewId: number;
  rating: number;
  comment: string | null;
  createdAt: Date;
};

export async function findOrderReview(
  executor: Database | Transaction,
  orderId: number,
  clientId?: number,
): Promise<OrderReviewSummary | null> {
  const condition =
    clientId === undefined
      ? eq(reviews.orderId, orderId)
      : and(eq(reviews.orderId, orderId), eq(reviews.clientId, clientId));

  const [row] = await executor
    .select({
      reviewId: reviews.reviewId,
      rating: reviews.rating,
      comment: reviews.comment,
      createdAt: reviews.createdAt,
    })
    .from(reviews)
    .where(condition)
    .limit(SINGLE_ROW_LIMIT);

  return row ?? null;
}
