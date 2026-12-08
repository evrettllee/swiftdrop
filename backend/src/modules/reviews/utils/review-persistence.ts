import { ConflictException, NotFoundException } from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import {
  REVIEWS_ORDER_UNIQUE,
  ROW_LOCK_NO_KEY_UPDATE,
  ROW_LOCK_SHARE,
  SINGLE_ROW_LIMIT,
} from '@/common/constants/database.constants';
import { getUniqueViolationConstraint } from '@/common/database/pg-errors';
import { ORDER_STATUS } from '@/common/enums/order-status.enum';
import type { Transaction } from '@/database/database.module';
import { orders, reviews } from '@/database/schema';
import { REVIEWS_ERROR_MESSAGES } from '../constants/reviews.constants';
import type { CreateReviewDto } from '../dto/create-review.dto';
import type { OrderReviewItem } from '../types/reviews.types';
import { isWithinReviewWindow } from './review-window';

const REVIEW_RETURN_COLUMNS = {
  reviewId: reviews.reviewId,
  orderId: reviews.orderId,
  rating: reviews.rating,
  comment: reviews.comment,
  createdAt: reviews.createdAt,
};

function isUniqueOrderReviewViolation(error: unknown): boolean {
  return getUniqueViolationConstraint(error) === REVIEWS_ORDER_UNIQUE;
}

export async function lockEligibleOrderForReview(
  tx: Transaction,
  clientId: number,
  orderId: number,
): Promise<{ orderId: number; courierId: number }> {
  const [order] = await tx
    .select({
      orderId: orders.orderId,
      status: orders.status,
      courierId: orders.courierId,
    })
    .from(orders)
    .where(and(eq(orders.orderId, orderId), eq(orders.clientId, clientId)))
    .limit(SINGLE_ROW_LIMIT)
    .for(ROW_LOCK_SHARE);

  if (!order) {
    throw new NotFoundException(REVIEWS_ERROR_MESSAGES.ORDER_NOT_FOUND);
  }
  if (order.status !== ORDER_STATUS.DELIVERED) {
    throw new ConflictException(REVIEWS_ERROR_MESSAGES.ORDER_NOT_DELIVERED);
  }
  if (order.courierId === null) {
    throw new ConflictException(REVIEWS_ERROR_MESSAGES.COURIER_NOT_ASSIGNED);
  }

  return { orderId: order.orderId, courierId: order.courierId };
}

export async function lockEditableReview(
  tx: Transaction,
  clientId: number,
  orderId: number,
  now: Date,
): Promise<OrderReviewItem> {
  const [existing] = await tx
    .select(REVIEW_RETURN_COLUMNS)
    .from(reviews)
    .where(and(eq(reviews.orderId, orderId), eq(reviews.clientId, clientId)))
    .limit(SINGLE_ROW_LIMIT)
    .for(ROW_LOCK_NO_KEY_UPDATE);

  if (!existing) {
    throw new NotFoundException(REVIEWS_ERROR_MESSAGES.REVIEW_NOT_FOUND);
  }
  if (!isWithinReviewWindow(existing.createdAt, now)) {
    throw new ConflictException(REVIEWS_ERROR_MESSAGES.EDIT_WINDOW_EXPIRED);
  }

  return existing;
}

export async function insertOrderReview(
  tx: Transaction,
  target: { orderId: number; courierId: number },
  clientId: number,
  dto: CreateReviewDto,
): Promise<OrderReviewItem> {
  try {
    const [inserted] = await tx
      .insert(reviews)
      .values({
        orderId: target.orderId,
        courierId: target.courierId,
        clientId,
        rating: dto.rating,
        comment: dto.comment,
      })
      .returning(REVIEW_RETURN_COLUMNS);

    return inserted;
  } catch (error) {
    if (isUniqueOrderReviewViolation(error)) {
      throw new ConflictException(REVIEWS_ERROR_MESSAGES.ALREADY_REVIEWED);
    }

    throw error;
  }
}

export async function updateOrderReviewRow(
  tx: Transaction,
  reviewId: number,
  dto: CreateReviewDto,
): Promise<OrderReviewItem> {
  const [updated] = await tx
    .update(reviews)
    .set({ rating: dto.rating, comment: dto.comment })
    .where(eq(reviews.reviewId, reviewId))
    .returning(REVIEW_RETURN_COLUMNS);

  return updated;
}

export async function deleteOrderReviewRow(tx: Transaction, reviewId: number): Promise<void> {
  await tx.delete(reviews).where(eq(reviews.reviewId, reviewId));
}
