import { Inject, Injectable, Logger } from '@nestjs/common';
import { and, count, eq, ne } from 'drizzle-orm';
import { transitionOrderStatus } from '@/common/database/order-status-transition';
import { ORDER_OFFER_STATUS } from '@/common/enums/order-offer-status.enum';
import { ORDER_STATUS } from '@/common/enums/order-status.enum';
import {
  isAutoSearchExpired,
  isManualAssignmentExpired,
} from '@/common/utils/order-assignment-deadline';
import { DRIZZLE } from '@/database/database.constants';
import type { Database } from '@/database/database.module';
import { orderOffers } from '@/database/schema';
import { OrderTransactionsService } from '@/modules/tracking/services/order-transactions.service';
import { MAX_OFFERS_PER_ORDER } from '../constants/assignment.constants';
import type { CourierCandidate, DispatchOrder } from '../types/assignment.types';
import { CourierCandidatesService } from './courier-candidates.service';
import { DispatchOrdersService } from './dispatch-orders.service';
import { OfferNotifierService } from './offer-notifier.service';
import { OfferRoutesService } from './offer-routes.service';
import { OrderOffersService } from './order-offers.service';

@Injectable()
export class OrderDispatchService {
  private readonly logger = new Logger(OrderDispatchService.name);

  constructor(
    @Inject(DRIZZLE) private readonly db: Database,
    private readonly dispatchOrders: DispatchOrdersService,
    private readonly candidates: CourierCandidatesService,
    private readonly routes: OfferRoutesService,
    private readonly offers: OrderOffersService,
    private readonly notifier: OfferNotifierService,
    private readonly orderTransactions: OrderTransactionsService,
  ) {}

  async dispatch(orderId: number, now?: Date, allowOffers: boolean = true): Promise<void> {
    const order = await this.dispatchOrders.load(orderId);
    const checkNow = now ?? new Date();

    if (!order) {
      this.logger.warn(`Order ${orderId} to dispatch is missing`);
      return;
    }

    if (
      order.status !== ORDER_STATUS.CONFIRMED ||
      order.paidAt === null ||
      order.confirmedAt === null ||
      isManualAssignmentExpired(order.paidAt, checkNow)
    ) {
      return;
    }

    if ((await this.countOffers(order)) >= MAX_OFFERS_PER_ORDER) {
      await this.moveToManual(orderId, `${MAX_OFFERS_PER_ORDER} offers were not accepted`);
      return;
    }

    if (isAutoSearchExpired(order.paidAt, order.confirmedAt, checkNow)) {
      await this.moveToManual(orderId, 'auto search window elapsed');
      return;
    }

    if (!allowOffers) {
      return;
    }

    await this.offerToAvailableCandidate(order, now, checkNow);
  }

  private async offerToAvailableCandidate(
    order: DispatchOrder,
    explicitNow: Date | undefined,
    initialNow: Date,
  ): Promise<void> {
    const candidates = await this.candidates.findNearest(order, initialNow);

    if (candidates.length > 0) {
      await this.offerToFastest(order, candidates, explicitNow);
    }
  }

  // Nothing happens when no route is built or the offer is not opened: the next round tries again.
  private async offerToFastest(
    order: DispatchOrder,
    candidates: CourierCandidate[],
    explicitNow: Date | undefined,
  ): Promise<boolean> {
    const plan = await this.routes.plan(order, candidates);
    const postRouteNow = explicitNow ?? new Date();

    if (isAutoSearchExpired(order.paidAt, order.confirmedAt, postRouteNow)) {
      if (!isManualAssignmentExpired(order.paidAt, postRouteNow)) {
        await this.moveToManual(order.orderId, 'auto search window elapsed');
      }

      return false;
    }

    const offerId = plan ? await this.offers.create(order.orderId, plan, explicitNow) : null;
    const offered = plan !== null && offerId !== null;

    if (offered) {
      await this.notifier.announce(offerId, plan.courierProfileId);
      this.logger.log(`Order ${order.orderId} offered to courier ${plan.courierProfileId}`);
    }

    return offered;
  }

  private async countOffers({ orderId, round }: DispatchOrder): Promise<number> {
    const [row] = await this.db
      .select({ total: count() })
      .from(orderOffers)
      .where(
        and(
          eq(orderOffers.orderId, orderId),
          eq(orderOffers.round, round),
          ne(orderOffers.status, ORDER_OFFER_STATUS.REVOKED),
        ),
      );

    return row?.total ?? 0;
  }

  private async moveToManual(orderId: number, reason: string): Promise<void> {
    const moved = await this.orderTransactions.run((orderTx) =>
      transitionOrderStatus(orderTx, {
        orderId,
        from: ORDER_STATUS.CONFIRMED,
        to: ORDER_STATUS.AWAITING_MANUAL_ASSIGNMENT,
        changedBy: null,
      }),
    );

    if (moved) {
      this.logger.warn(`Order ${orderId} needs manual assignment: ${reason}`);
    }
  }
}
