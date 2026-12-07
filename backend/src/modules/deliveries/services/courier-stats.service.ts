import { Inject, Injectable } from '@nestjs/common';
import { and, count, eq, gte, lt, type SQL, sql } from 'drizzle-orm';
import { APP_TIME_ZONE } from '@/common/constants/time.constants';
import { findCourierRatingSummary } from '@/common/database/courier-ratings';
import { ORDER_OFFER_STATUS } from '@/common/enums/order-offer-status.enum';
import { ORDER_STATUS } from '@/common/enums/order-status.enum';
import { DRIZZLE } from '@/database/database.constants';
import type { Database } from '@/database/database.module';
import { orderOffers, orders } from '@/database/schema';
import type { CourierTodayStats } from '../types/deliveries.types';

@Injectable()
export class CourierStatsService {
  constructor(@Inject(DRIZZLE) private readonly db: Database) {}

  // The two counts do not depend on each other, so they are read at once.
  async today(courierProfileId: number, now: Date = new Date()): Promise<CourierTodayStats> {
    const dayStart = this.dayStart(now);
    const nextDayStart = this.nextDayStart(dayStart);
    const [deliveries, offers, ratings] = await Promise.all([
      this.countDeliveries(courierProfileId, dayStart, nextDayStart),
      this.countOffers(courierProfileId, dayStart, nextDayStart),
      findCourierRatingSummary(this.db, courierProfileId),
    ]);

    return {
      delivered: deliveries?.delivered ?? 0,
      distanceKm: deliveries?.distanceKm ?? 0,
      offersReceived: offers?.received ?? 0,
      offersAccepted: offers?.accepted ?? 0,
      rating: ratings.ratingAverage,
      ratingCount: ratings.ratingCount,
    };
  }

  private async countDeliveries(courierProfileId: number, dayStart: SQL, nextDayStart: SQL) {
    const [deliveries] = await this.db
      .select({
        delivered: count(),
        distanceKm: sql<number>`coalesce(sum(${orders.distanceKm}), 0)`.mapWith(Number),
      })
      .from(orders)
      .where(
        and(
          eq(orders.courierId, courierProfileId),
          eq(orders.status, ORDER_STATUS.DELIVERED),
          gte(orders.finishedAt, dayStart),
          lt(orders.finishedAt, nextDayStart),
        ),
      );

    return deliveries;
  }

  private async countOffers(courierProfileId: number, dayStart: SQL, nextDayStart: SQL) {
    const [offers] = await this.db
      .select({
        received: count(),
        accepted:
          sql<number>`count(*) filter (where ${orderOffers.status} = ${ORDER_OFFER_STATUS.ACCEPTED})`.mapWith(
            Number,
          ),
      })
      .from(orderOffers)
      .where(
        and(
          eq(orderOffers.courierId, courierProfileId),
          gte(orderOffers.offeredAt, dayStart),
          lt(orderOffers.offeredAt, nextDayStart),
        ),
      );

    return offers;
  }

  // Midnight in Minsk on the day of the moment, whatever the time zone of the server is.
  private dayStart(now: Date): SQL {
    return sql`date_trunc('day', ${now}::timestamptz AT TIME ZONE ${APP_TIME_ZONE}) AT TIME ZONE ${APP_TIME_ZONE}`;
  }

  private nextDayStart(dayStart: SQL): SQL {
    return sql`((${dayStart}) AT TIME ZONE ${APP_TIME_ZONE} + interval '1 day') AT TIME ZONE ${APP_TIME_ZONE}`;
  }
}
