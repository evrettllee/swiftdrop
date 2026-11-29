import { ConflictException, Inject, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import {
  REVIEWS_ORDER_UNIQUE,
  ROW_LOCK_SHARE,
  SINGLE_ROW_LIMIT,
} from '@/common/constants/database.constants';
import { getUniqueViolationConstraint } from '@/common/database/pg-errors';
import { ORDER_STATUS } from '@/common/enums/order-status.enum';
import { DRIZZLE } from '@/database/database.constants';
import type { Database, Transaction } from '@/database/database.module';
import { orders, reviews } from '@/database/schema';
import { REVIEWS_ERROR_MESSAGES } from '../constants/reviews.constants';
import type { CreateReviewDto } from '../dto/create-review.dto';
import type { OrderReviewItem } from '../types/reviews.types';

function isUniqueOrderReviewViolation(error: unknown): boolean {
  return getUniqueViolationConstraint(error) === REVIEWS_ORDER_UNIQUE;
}

@Injectable()
export class ReviewsService {
  private readonly logger = new Logger(ReviewsService.name);

  constructor(@Inject(DRIZZLE) private readonly db: Database) {}

  async submit(clientId: number, orderId: number, dto: CreateReviewDto): Promise<OrderReviewItem> {
    const created = await this.db.transaction(async (tx) => {
      const target = await this.findReviewTarget(tx, clientId, orderId);

      return this.insertReview(tx, target, clientId, dto);
    });

    this.logger.log(
      `Order ${orderId} reviewed by client ${clientId} with rating ${created.rating}`,
    );

    return {
      reviewId: created.reviewId,
      orderId: created.orderId,
      rating: created.rating,
      comment: created.comment,
      createdAt: created.createdAt,
    };
  }

  private async findReviewTarget(tx: Transaction, clientId: number, orderId: number) {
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

  private async insertReview(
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
        .returning({
          reviewId: reviews.reviewId,
          orderId: reviews.orderId,
          rating: reviews.rating,
          comment: reviews.comment,
          createdAt: reviews.createdAt,
        });

      return inserted;
    } catch (error) {
      if (isUniqueOrderReviewViolation(error)) {
        throw new ConflictException(REVIEWS_ERROR_MESSAGES.ALREADY_REVIEWED);
      }

      throw error;
    }
  }
}
