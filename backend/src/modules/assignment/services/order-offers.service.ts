import { Inject, Injectable, Logger } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import { ROW_LOCK_NO_KEY_UPDATE, SINGLE_ROW_LIMIT } from '@/common/constants/database.constants';
import { isLockConflict } from '@/common/database/lock-conflict';
import { NOTIFICATION_CATEGORY } from '@/common/enums/notification-category.enum';
import { NOTIFICATION_EVENT_TYPE } from '@/common/enums/notification-event-type.enum';
import { ORDER_STATUS, type OrderStatus } from '@/common/enums/order-status.enum';
import { isAutoSearchExpired } from '@/common/utils/order-assignment-deadline';
import { DRIZZLE } from '@/database/database.constants';
import type { Database, Transaction } from '@/database/database.module';
import { courierProfiles, orderOffers, orders } from '@/database/schema';
import { CourierProfilesService } from '@/modules/couriers/services/courier-profiles.service';
import { NOTIFICATION_EVENT_TEMPLATES } from '@/modules/notifications/constants/notification-texts.constants';
import { NotificationsService } from '@/modules/notifications/services/notifications.service';
import type { PublishedNotification } from '@/modules/notifications/types/notifications.types';
import { OFFER_TTL_MS } from '../constants/assignment.constants';
import type { OfferPlan } from '../types/assignment.types';

function isOrderEligibleForOffer(
  order: { status: OrderStatus; paidAt: Date | null; confirmedAt: Date | null } | undefined,
  isOnShift: boolean,
  checkNow: Date,
): boolean {
  return (
    order?.status === ORDER_STATUS.CONFIRMED &&
    order.paidAt !== null &&
    order.confirmedAt !== null &&
    isOnShift &&
    !isAutoSearchExpired(order.paidAt, order.confirmedAt, checkNow)
  );
}

@Injectable()
export class OrderOffersService {
  private readonly logger = new Logger(OrderOffersService.name);

  constructor(
    @Inject(DRIZZLE) private readonly db: Database,
    private readonly profiles: CourierProfilesService,
    private readonly notifications: NotificationsService,
  ) {}

  async create(orderId: number, plan: OfferPlan, now?: Date): Promise<number | null> {
    let result: { offerId: number | null; pendingNotifications: PublishedNotification[] } = {
      offerId: null,
      pendingNotifications: [],
    };

    try {
      result = await this.db.transaction((tx) => this.insertOffer(tx, orderId, plan, now));
      this.notifications.publish(result.pendingNotifications);
    } catch (error) {
      if (!isLockConflict(error)) {
        throw error;
      }

      this.logger.warn(
        `Order ${orderId} or courier ${plan.courierProfileId} is busy, no offer now`,
      );
    }

    return result.offerId;
  }

  private async insertOffer(
    tx: Transaction,
    orderId: number,
    plan: OfferPlan,
    explicitNow?: Date,
  ): Promise<{ offerId: number | null; pendingNotifications: PublishedNotification[] }> {
    const [order] = await tx
      .select({
        status: orders.status,
        round: orders.assignmentRound,
        paidAt: orders.paidAt,
        confirmedAt: orders.confirmedAt,
      })
      .from(orders)
      .where(eq(orders.orderId, orderId))
      .limit(SINGLE_ROW_LIMIT)
      .for(ROW_LOCK_NO_KEY_UPDATE);
    const isOnShift = await this.profiles.lockIsAvailable(tx, plan.courierProfileId);
    const checkNow = explicitNow ?? new Date();

    if (!isOrderEligibleForOffer(order, isOnShift, checkNow)) {
      return { offerId: null, pendingNotifications: [] };
    }

    const [offer] = await tx
      .insert(orderOffers)
      .values({
        orderId,
        courierId: plan.courierProfileId,
        offeredAt: checkNow,
        expiresAt: new Date(checkNow.getTime() + OFFER_TTL_MS),
        pickupEtaSec: plan.pickupEtaSec,
        totalEtaSec: plan.totalEtaSec,
        round: order.round,
      })
      .onConflictDoNothing()
      .returning({ offerId: orderOffers.offerId });

    if (!offer) {
      return { offerId: null, pendingNotifications: [] };
    }

    const pendingNotifications = await this.recordOfferNotification(
      tx,
      orderId,
      offer.offerId,
      plan.courierProfileId,
    );

    return { offerId: offer.offerId, pendingNotifications };
  }

  private async recordOfferNotification(
    tx: Transaction,
    orderId: number,
    offerId: number,
    courierProfileId: number,
  ): Promise<PublishedNotification[]> {
    const [profile] = await tx
      .select({ userId: courierProfiles.userId })
      .from(courierProfiles)
      .where(eq(courierProfiles.courierProfileId, courierProfileId))
      .limit(SINGLE_ROW_LIMIT);

    if (!profile) {
      return [];
    }

    const template = NOTIFICATION_EVENT_TEMPLATES[NOTIFICATION_EVENT_TYPE.ORDER_OFFER_RECEIVED];

    return this.notifications.createInTx(tx, {
      userId: profile.userId,
      category: NOTIFICATION_CATEGORY.ORDERS,
      eventType: NOTIFICATION_EVENT_TYPE.ORDER_OFFER_RECEIVED,
      title: template.title,
      body: template.body(orderId),
      payload: { orderId, offerId },
      eventKey: `order_offer:${offerId}`,
    });
  }
}
