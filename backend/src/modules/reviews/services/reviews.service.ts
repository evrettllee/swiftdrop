import { Inject, Injectable, Logger } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import { SINGLE_ROW_LIMIT } from '@/common/constants/database.constants';
import { ORDER_BUSY_MESSAGE } from '@/common/constants/orders.constants';
import { withLockConflict } from '@/common/database/lock-conflict';
import { NOTIFICATION_CATEGORY } from '@/common/enums/notification-category.enum';
import { NOTIFICATION_EVENT_TYPE } from '@/common/enums/notification-event-type.enum';
import { DRIZZLE } from '@/database/database.constants';
import type { Database, Transaction } from '@/database/database.module';
import { courierProfiles } from '@/database/schema';
import { NOTIFICATION_EVENT_TEMPLATES } from '@/modules/notifications/constants/notification-texts.constants';
import { NotificationsService } from '@/modules/notifications/services/notifications.service';
import type { PublishedNotification } from '@/modules/notifications/types/notifications.types';
import type { CreateReviewDto } from '../dto/create-review.dto';
import type { OrderReviewItem } from '../types/reviews.types';
import {
  deleteOrderReviewRow,
  insertOrderReview,
  lockEditableReview,
  lockEligibleOrderForReview,
  updateOrderReviewRow,
} from '../utils/review-persistence';

@Injectable()
export class ReviewsService {
  private readonly logger = new Logger(ReviewsService.name);

  constructor(
    @Inject(DRIZZLE) private readonly db: Database,
    private readonly notifications: NotificationsService,
  ) {}

  async submit(clientId: number, orderId: number, dto: CreateReviewDto): Promise<OrderReviewItem> {
    const { created, pendingNotifications } = await withLockConflict(
      () =>
        this.db.transaction(async (tx) => {
          const target = await lockEligibleOrderForReview(tx, clientId, orderId);
          const inserted = await insertOrderReview(tx, target, clientId, dto);
          const notifications = await this.recordReviewNotification(tx, target.courierId, inserted);

          return { created: inserted, pendingNotifications: notifications };
        }),
      ORDER_BUSY_MESSAGE,
    );

    this.notifications.publish(pendingNotifications);
    this.logger.log(
      `Order ${orderId} reviewed by client ${clientId} with rating ${created.rating}`,
    );

    return created;
  }

  async update(
    clientId: number,
    orderId: number,
    dto: CreateReviewDto,
    now: Date = new Date(),
  ): Promise<OrderReviewItem> {
    const updated = await withLockConflict(
      () =>
        this.db.transaction(async (tx) => {
          await lockEligibleOrderForReview(tx, clientId, orderId);
          const existing = await lockEditableReview(tx, clientId, orderId, now);

          return updateOrderReviewRow(tx, existing.reviewId, dto);
        }),
      ORDER_BUSY_MESSAGE,
    );

    this.logger.log(
      `Order ${orderId} review updated by client ${clientId} to rating ${updated.rating}`,
    );

    return updated;
  }

  async remove(clientId: number, orderId: number, now: Date = new Date()): Promise<void> {
    await withLockConflict(
      () =>
        this.db.transaction(async (tx) => {
          await lockEligibleOrderForReview(tx, clientId, orderId);
          const existing = await lockEditableReview(tx, clientId, orderId, now);

          await deleteOrderReviewRow(tx, existing.reviewId);
        }),
      ORDER_BUSY_MESSAGE,
    );

    this.logger.log(`Order ${orderId} review deleted by client ${clientId}`);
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
}
