import { ConflictException, Inject, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import {
  REVIEWS_ORDER_UNIQUE,
  ROW_LOCK_SHARE,
  SINGLE_ROW_LIMIT,
} from '@/common/constants/database.constants';
import { getUniqueViolationConstraint } from '@/common/database/pg-errors';
import { NOTIFICATION_CATEGORY } from '@/common/enums/notification-category.enum';
import { NOTIFICATION_EVENT_TYPE } from '@/common/enums/notification-event-type.enum';
import { ORDER_STATUS } from '@/common/enums/order-status.enum';
import { DRIZZLE } from '@/database/database.constants';
import type { Database, Transaction } from '@/database/database.module';
import { courierProfiles, orders, reviews } from '@/database/schema';
import { NOTIFICATION_EVENT_TEMPLATES } from '@/modules/notifications/constants/notification-texts.constants';
import { NotificationsService } from '@/modules/notifications/services/notifications.service';
import type { PublishedNotification } from '@/modules/notifications/types/notifications.types';
import { REVIEWS_ERROR_MESSAGES } from '../constants/reviews.constants';
import type { CreateReviewDto } from '../dto/create-review.dto';
import type { OrderReviewItem } from '../types/reviews.types';

function isUniqueOrderReviewViolation(error: unknown): boolean {
  return getUniqueViolationConstraint(error) === REVIEWS_ORDER_UNIQUE;
}

@Injectable()
export class ReviewsService {
  private readonly logger = new Logger(ReviewsService.name);

  constructor(
    @Inject(DRIZZLE) private readonly db: Database,
    private readonly notifications: NotificationsService,
  ) {}

  async submit(clientId: number, orderId: number, dto: CreateReviewDto): Promise<OrderReviewItem> {
    const { created, pendingNotifications } = await this.db.transaction(async (tx) => {
      const target = await this.findReviewTarget(tx, clientId, orderId);
      const inserted = await this.insertReview(tx, target, clientId, dto);
      const notifications = await this.recordReviewNotification(tx, target.courierId, inserted);

      return { created: inserted, pendingNotifications: notifications };
    });

    this.notifications.publish(pendingNotifications);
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

  private async recordReviewNotification(
    tx: Transaction,
    courierProfileId: number,
    review: OrderReviewItem,
  ): Promise<PublishedNotification[]> {
    const [profile] = await tx
      .select({ userId: courierProfiles.userId })
      .from(courierProfiles)
      .where(eq(courierProfiles.courierProfileId, courierProfileId))
      .limit(SINGLE_ROW_LIMIT);

    if (!profile) {
      return [];
    }

    const template = NOTIFICATION_EVENT_TEMPLATES[NOTIFICATION_EVENT_TYPE.REVIEW_RECEIVED];

    return this.notifications.createInTx(tx, {
      userId: profile.userId,
      category: NOTIFICATION_CATEGORY.REVIEWS,
      eventType: NOTIFICATION_EVENT_TYPE.REVIEW_RECEIVED,
      title: template.title,
      body: template.body(review.orderId, review.rating),
      payload: { orderId: review.orderId, reviewId: review.reviewId },
      eventKey: `review_received:${review.reviewId}`,
    });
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
