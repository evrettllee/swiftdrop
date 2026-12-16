import { Inject, Injectable, Logger } from '@nestjs/common';
import { and, eq, lte } from 'drizzle-orm';
import { ROW_LOCK_UPDATE, SINGLE_ROW_LIMIT } from '@/common/constants/database.constants';
import { PAYMENT_DEADLINE_MS } from '@/common/constants/orders.constants';
import { isLockConflict } from '@/common/database/lock-conflict';
import { transitionOrderStatus } from '@/common/database/order-status-transition';
import { ORDER_STATUS } from '@/common/enums/order-status.enum';
import { describeError } from '@/common/utils/describe-error';
import { isPaymentExpired } from '@/common/utils/order-assignment-deadline';
import { DRIZZLE } from '@/database/database.constants';
import type { Database } from '@/database/database.module';
import { orders } from '@/database/schema';
import { PaymentCancellationService } from '@/modules/payments/services/payment-cancellation.service';
import { OrderTransactionsService } from '@/modules/tracking/services/order-transactions.service';
import { UNPAID_ORDERS_BATCH_SIZE } from '../constants/orders.constants';

@Injectable()
export class UnpaidOrdersService {
  private readonly logger = new Logger(UnpaidOrdersService.name);

  constructor(
    @Inject(DRIZZLE) private readonly db: Database,
    private readonly paymentCancellation: PaymentCancellationService,
    private readonly orderTransactions: OrderTransactionsService,
  ) {}

  async cancelExpired(explicitNow?: Date): Promise<number> {
    const queryNow = explicitNow ?? new Date();
    const deadline = new Date(queryNow.getTime() - PAYMENT_DEADLINE_MS);
    const expired = await this.db
      .select({ orderId: orders.orderId })
      .from(orders)
      .where(and(eq(orders.status, ORDER_STATUS.PENDING), lte(orders.createdAt, deadline)))
      .orderBy(orders.createdAt)
      .limit(UNPAID_ORDERS_BATCH_SIZE);
    let cancelledCount = 0;

    for (const { orderId } of expired) {
      if (await this.cancelOne(orderId, explicitNow)) {
        cancelledCount += 1;
      }
    }

    if (cancelledCount > 0) {
      this.logger.log(`Cancelled ${cancelledCount} unpaid orders`);
    }

    return cancelledCount;
  }

  private async cancelOne(orderId: number, explicitNow?: Date): Promise<boolean> {
    let isCancelled = false;

    try {
      isCancelled = await this.orderTransactions.run(async (orderTx) => {
        const [order] = await orderTx.tx
          .select({ status: orders.status, createdAt: orders.createdAt })
          .from(orders)
          .where(eq(orders.orderId, orderId))
          .limit(SINGLE_ROW_LIMIT)
          .for(ROW_LOCK_UPDATE);
        const checkNow = explicitNow ?? new Date();

        if (
          !order ||
          order.status !== ORDER_STATUS.PENDING ||
          !isPaymentExpired(order.createdAt, checkNow)
        ) {
          return false;
        }

        const updated = await transitionOrderStatus(orderTx, {
          orderId,
          from: ORDER_STATUS.PENDING,
          to: ORDER_STATUS.CANCELLED,
          changedBy: null,
          now: checkNow,
        });

        if (updated) {
          await this.paymentCancellation.releaseOrderPayments(orderId, orderTx);
        }

        return Boolean(updated);
      });
    } catch (error) {
      if (isLockConflict(error)) {
        // Another operation holds the order (a payment being started or settled): nothing is
        // wrong, the order is looked at again on the next run.
        this.logger.warn(`Order ${orderId} is busy, it is left for the next run`);
      } else {
        this.logger.error(`Order ${orderId} was not cancelled: ${describeError(error)}`);
      }
    }

    return isCancelled;
  }
}
