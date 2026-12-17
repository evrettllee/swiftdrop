import { Inject, Injectable, Logger } from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import { ROW_LOCK_UPDATE, SINGLE_ROW_LIMIT } from '@/common/constants/database.constants';
import { isLockConflict } from '@/common/database/lock-conflict';
import { transitionOrderStatus } from '@/common/database/order-status-transition';
import { ORDER_OFFER_STATUS } from '@/common/enums/order-offer-status.enum';
import { ORDER_STATUS } from '@/common/enums/order-status.enum';
import { describeError } from '@/common/utils/describe-error';
import { hasElapsedSince } from '@/common/utils/order-assignment-deadline';
import { DRIZZLE } from '@/database/database.constants';
import type { Database, Transaction } from '@/database/database.module';
import { orderOffers, orders } from '@/database/schema';
import { PaymentCancellationService } from '@/modules/payments/services/payment-cancellation.service';
import { SOCKET_EVENTS } from '@/modules/realtime/constants/socket-events.constants';
import { RealtimeEventsService } from '@/modules/realtime/services/realtime-events.service';
import { OrderTransactionsService } from '@/modules/tracking/services/order-transactions.service';
import {
  EXPIRATION_POLICIES,
  type ExpirationPolicy,
  findExpiredCandidateIds,
} from '../utils/paid-order-expiration-policies';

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

  async expireEligible(explicitNow?: Date): Promise<number> {
    const queryNow = explicitNow ?? new Date();
    let cancelledCount = 0;

    for (const policy of EXPIRATION_POLICIES) {
      const candidateIds = await findExpiredCandidateIds(this.db, queryNow, policy);

      for (const orderId of candidateIds) {
        if (await this.expireOne(orderId, policy, explicitNow)) {
          cancelledCount += 1;
        }
      }
    }

    if (cancelledCount > 0) {
      this.logger.log(`Expired and cancelled ${cancelledCount} unassigned paid orders`);
    }

    return cancelledCount;
  }

  private async expireOne(
    orderId: number,
    policy: ExpirationPolicy,
    explicitNow?: Date,
  ): Promise<boolean> {
    const outcome = await this.runCancelTransaction(orderId, policy, explicitNow);

    if (!outcome.cancelled) {
      return false;
    }

    this.withdrawOffersSafely(orderId, outcome.revoked);
    await this.releasePaymentsSafely(orderId);

    return true;
  }

  private async runCancelTransaction(
    orderId: number,
    policy: ExpirationPolicy,
    explicitNow?: Date,
  ): Promise<ExpirationOutcome> {
    try {
      return await this.orderTransactions.run(async (orderTx) => {
        const [order] = await orderTx.tx
          .select({ status: orders.status, courierId: orders.courierId, paidAt: orders.paidAt })
          .from(orders)
          .where(eq(orders.orderId, orderId))
          .limit(SINGLE_ROW_LIMIT)
          .for(ROW_LOCK_UPDATE);
        const now = explicitNow ?? new Date();

        if (
          !order ||
          !policy.statuses.includes(order.status) ||
          order.courierId !== null ||
          !hasElapsedSince(order.paidAt, now, policy.deadlineMs)
        ) {
          return { cancelled: false, revoked: [] };
        }

        const revoked = policy.revokeOffers
          ? await this.revokePendingOffers(orderTx.tx, orderId)
          : [];
        const updated = await transitionOrderStatus(orderTx, {
          orderId,
          from: policy.statuses,
          to: ORDER_STATUS.CANCELLED,
          changedBy: null,
          comment: policy.comment,
          now,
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

  private revokePendingOffers(tx: Transaction, orderId: number): Promise<RevokedOffer[]> {
    return tx
      .update(orderOffers)
      .set({ status: ORDER_OFFER_STATUS.REVOKED })
      .where(
        and(eq(orderOffers.orderId, orderId), eq(orderOffers.status, ORDER_OFFER_STATUS.PENDING)),
      )
      .returning({ offerId: orderOffers.offerId, courierId: orderOffers.courierId });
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
