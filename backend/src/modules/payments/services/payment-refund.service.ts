import { Inject, Injectable, InternalServerErrorException, Logger } from '@nestjs/common';
import { and, eq, sql } from 'drizzle-orm';
import { SINGLE_ROW_LIMIT } from '@/common/constants/database.constants';
import type { OrderTransaction } from '@/common/database/order-status-transition';
import { NOTIFICATION_CATEGORY } from '@/common/enums/notification-category.enum';
import { NOTIFICATION_EVENT_TYPE } from '@/common/enums/notification-event-type.enum';
import { PAYMENT_STATUS } from '@/common/enums/payment-status.enum';
import { DRIZZLE } from '@/database/database.constants';
import type { Database, Transaction } from '@/database/database.module';
import { orders, payments } from '@/database/schema';
import { NOTIFICATION_EVENT_TEMPLATES } from '@/modules/notifications/constants/notification-texts.constants';
import { NotificationsService } from '@/modules/notifications/services/notifications.service';
import type { CreateNotificationInput } from '@/modules/notifications/types/notifications.types';
import { addOrderTransactionNotifications } from '@/modules/tracking/utils/order-transaction-context';
import { PaymentGateway } from '../contracts/payment-gateway.contract';
import { PAYMENTS_ERROR_MESSAGES } from '../constants/payments.constants';

type RefundUpdateResult = {
  updated: boolean;
  notification: CreateNotificationInput | null;
};

@Injectable()
export class PaymentRefundService {
  private readonly logger = new Logger(PaymentRefundService.name);

  constructor(
    @Inject(DRIZZLE) private readonly db: Database,
    private readonly gateway: PaymentGateway,
    private readonly notifications: NotificationsService,
  ) {}

  // Returns the money of a paid payment, a payment in any other status is left alone,
  // so a repeated call is safe. The status changes only after the payment system confirmed the refund.
  async refundPayment(paymentId: number, orderTx?: OrderTransaction): Promise<boolean> {
    const reader = orderTx?.tx ?? this.db;
    const [payment] = await reader
      .select({ status: payments.status, paymentRef: payments.stripePaymentId })
      .from(payments)
      .where(eq(payments.paymentId, paymentId))
      .limit(SINGLE_ROW_LIMIT);
    let isRefunded = false;

    if (payment?.status === PAYMENT_STATUS.PAID) {
      if (!payment.paymentRef) {
        this.logger.error(`Paid payment ${paymentId} has no payment reference`);
        throw new InternalServerErrorException(PAYMENTS_ERROR_MESSAGES.REFUND_FAILED);
      }

      await this.gateway.refund(payment.paymentRef);
      isRefunded = orderTx
        ? await this.completeOrderTxRefund(paymentId, orderTx)
        : await this.completeStandaloneRefund(paymentId);
    }

    return isRefunded;
  }

  // Returns all paid payments of an order, the number of refunded payments is the result.
  async refundOrderPayments(orderId: number, orderTx?: OrderTransaction): Promise<number> {
    const reader = orderTx?.tx ?? this.db;
    const paid = await reader
      .select({ paymentId: payments.paymentId })
      .from(payments)
      .where(and(eq(payments.orderId, orderId), eq(payments.status, PAYMENT_STATUS.PAID)));
    let refundedCount = 0;

    for (const { paymentId } of paid) {
      if (await this.refundPayment(paymentId, orderTx)) {
        refundedCount += 1;
      }
    }

    return refundedCount;
  }

  private async completeOrderTxRefund(
    paymentId: number,
    orderTx: OrderTransaction,
  ): Promise<boolean> {
    const result = await this.markRefundedInTx(orderTx.tx, paymentId);

    if (result.updated) {
      if (result.notification) {
        addOrderTransactionNotifications(orderTx, [result.notification]);
      }
      this.logger.log(`Payment ${paymentId} refunded`);
    }

    return result.updated;
  }

  private async completeStandaloneRefund(paymentId: number): Promise<boolean> {
    const outcome = await this.db.transaction(async (tx) => {
      const result = await this.markRefundedInTx(tx, paymentId);
      const notifications = result.notification
        ? await this.notifications.createInTx(tx, result.notification)
        : [];

      return { updated: result.updated, notifications };
    });

    if (outcome.updated) {
      this.notifications.publish(outcome.notifications);
      this.logger.log(`Payment ${paymentId} refunded`);
    }

    return outcome.updated;
  }

  private async markRefundedInTx(tx: Transaction, paymentId: number): Promise<RefundUpdateResult> {
    const [updated] = await tx
      .update(payments)
      .set({ status: PAYMENT_STATUS.REFUNDED, refundedAt: sql`now()` })
      .where(and(eq(payments.paymentId, paymentId), eq(payments.status, PAYMENT_STATUS.PAID)))
      .returning({ orderId: payments.orderId });

    if (!updated) {
      return { updated: false, notification: null };
    }

    const [order] = await tx
      .select({ clientId: orders.clientId })
      .from(orders)
      .where(eq(orders.orderId, updated.orderId))
      .limit(SINGLE_ROW_LIMIT);

    if (!order) {
      return { updated: true, notification: null };
    }

    const template = NOTIFICATION_EVENT_TEMPLATES[NOTIFICATION_EVENT_TYPE.PAYMENT_REFUNDED];

    return {
      updated: true,
      notification: {
        userId: order.clientId,
        category: NOTIFICATION_CATEGORY.PAYMENTS,
        eventType: NOTIFICATION_EVENT_TYPE.PAYMENT_REFUNDED,
        title: template.title,
        body: template.body(updated.orderId),
        payload: { orderId: updated.orderId, paymentId },
        eventKey: `payment_refunded:${paymentId}`,
      },
    };
  }
}
