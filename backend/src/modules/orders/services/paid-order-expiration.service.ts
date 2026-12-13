import { Inject, Injectable, Logger } from '@nestjs/common';
import { and, asc, eq, inArray, isNotNull, isNull, lte } from 'drizzle-orm';
import { ROW_LOCK_UPDATE, SINGLE_ROW_LIMIT } from '@/common/constants/database.constants';
import {
  MANUAL_ASSIGNMENT_DEADLINE_MS,
  PAID_ORDER_EXPIRATION_REASON,
} from '@/common/constants/orders.constants';
import { isLockConflict } from '@/common/database/lock-conflict';
import { transitionOrderStatus } from '@/common/database/order-status-transition';
import { ORDER_OFFER_STATUS } from '@/common/enums/order-offer-status.enum';
import { ORDER_STATUS } from '@/common/enums/order-status.enum';
import { describeError } from '@/common/utils/describe-error';
import { isManualAssignmentExpired } from '@/common/utils/order-assignment-deadline';
import { DRIZZLE } from '@/database/database.constants';
import type { Database } from '@/database/database.module';
import { orderOffers, orders } from '@/database/schema';
import { PaymentCancellationService } from '@/modules/payments/services/payment-cancellation.service';
import { SOCKET_EVENTS } from '@/modules/realtime/constants/socket-events.constants';
import { RealtimeEventsService } from '@/modules/realtime/services/realtime-events.service';
import { OrderTransactionsService } from '@/modules/tracking/services/order-transactions.service';
import {
  PAID_ORDER_EXPIRABLE_STATUSES,
  PAID_ORDER_EXPIRATION_BATCH_SIZE,
} from '../constants/orders.constants';

type RevokedOffer = { offerId: number; courierId: number };
type ExpirationOutcome = { cancelled: boolean; revoked: RevokedOffer[] };

@Injectable()
export class PaidOrderExpirationService {
  private readonly logger = new Logger(PaidOrderExpirationService.name);

  constructor(
    @Inject(DRIZZLE) private readonly db: Database,
    private readonly paymentCancellation: PaymentCancellationService,
    private readonly events: RealtimeEventsService,
    private readonly orderTransactions: OrderTransactionsService,
  ) {}

  async expireEligible(now: Date = new Date()): Promise<number> {
    const deadline = new Date(now.getTime() - MANUAL_ASSIGNMENT_DEADLINE_MS);
    const expired = await this.db
      .select({ orderId: orders.orderId })
      .from(orders)
      .where(
        and(
          inArray(orders.status, [...PAID_ORDER_EXPIRABLE_STATUSES]),
          isNull(orders.courierId),
          isNotNull(orders.paidAt),
          lte(orders.paidAt, deadline),
        ),
      )
      .orderBy(asc(orders.paidAt), asc(orders.orderId))
      .limit(PAID_ORDER_EXPIRATION_BATCH_SIZE);
    let cancelledCount = 0;

    for (const { orderId } of expired) {
      if (await this.expireOne(orderId, now)) {
        cancelledCount += 1;
      }
    }

    if (cancelledCount > 0) {
      this.logger.log(`Expired and cancelled ${cancelledCount} unassigned paid orders`);
    }

    return cancelledCount;
  }

  private async expireOne(orderId: number, now: Date): Promise<boolean> {
    const outcome = await this.runCancelTransaction(orderId, now);

    if (!outcome.cancelled) {
      return false;
    }

    this.withdrawOffersSafely(orderId, outcome.revoked);
    await this.releasePaymentsSafely(orderId);

    return true;
  }

  private async runCancelTransaction(orderId: number, now: Date): Promise<ExpirationOutcome> {
    try {
      return await this.orderTransactions.run(async (orderTx) => {
        const { tx } = orderTx;
        const [order] = await tx
          .select({
            status: orders.status,
            courierId: orders.courierId,
            paidAt: orders.paidAt,
          })
          .from(orders)
          .where(eq(orders.orderId, orderId))
          .limit(SINGLE_ROW_LIMIT)
          .for(ROW_LOCK_UPDATE);

        if (
          !order ||
          !PAID_ORDER_EXPIRABLE_STATUSES.includes(order.status) ||
          order.courierId !== null ||
          !isManualAssignmentExpired(order.paidAt, now)
        ) {
          return { cancelled: false, revoked: [] };
        }

        const revoked = await tx
          .update(orderOffers)
          .set({ status: ORDER_OFFER_STATUS.REVOKED })
          .where(
            and(
              eq(orderOffers.orderId, orderId),
              eq(orderOffers.status, ORDER_OFFER_STATUS.PENDING),
            ),
          )
          .returning({ offerId: orderOffers.offerId, courierId: orderOffers.courierId });

        const updated = await transitionOrderStatus(orderTx, {
          orderId,
          from: PAID_ORDER_EXPIRABLE_STATUSES,
          to: ORDER_STATUS.CANCELLED,
          changedBy: null,
          comment: PAID_ORDER_EXPIRATION_REASON,
        });

        return { cancelled: Boolean(updated), revoked };
      });
    } catch (error) {
      if (isLockConflict(error)) {
        this.logger.warn(`Paid order ${orderId} is busy, it is left for the next run`);
      } else {
        this.logger.error(`Paid order ${orderId} was not expired: ${describeError(error)}`);
      }

      return { cancelled: false, revoked: [] };
    }
  }

  private withdrawOffersSafely(orderId: number, revoked: readonly RevokedOffer[]): void {
    try {
      for (const offer of revoked) {
        this.events.toCourier(offer.courierId, SOCKET_EVENTS.OFFER_CLOSED, {
          offerId: offer.offerId,
        });
      }
    } catch (error) {
      this.logger.error(
        `Couriers of expired order ${orderId} not told of offer withdrawal: ${describeError(error)}`,
      );
    }
  }

  private async releasePaymentsSafely(orderId: number): Promise<void> {
    try {
      await this.paymentCancellation.releaseOrderPayments(orderId);
    } catch (error) {
      this.logger.error(
        `Payments of expired order ${orderId} need reconciliation: ${describeError(error)}`,
      );
    }
  }
}
