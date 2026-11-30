import { Inject, Injectable, InternalServerErrorException, Logger } from '@nestjs/common';
import { and, eq, sql } from 'drizzle-orm';
import { SINGLE_ROW_LIMIT } from '@/common/constants/database.constants';
import { NOTIFICATION_CATEGORY } from '@/common/enums/notification-category.enum';
import { NOTIFICATION_EVENT_TYPE } from '@/common/enums/notification-event-type.enum';
import { PAYMENT_STATUS } from '@/common/enums/payment-status.enum';
import { DRIZZLE } from '@/database/database.constants';
import type { Database } from '@/database/database.module';
import { orders, payments } from '@/database/schema';
import { NOTIFICATION_EVENT_TEMPLATES } from '@/modules/notifications/constants/notification-texts.constants';
import { NotificationsService } from '@/modules/notifications/services/notifications.service';
import { PaymentGateway } from '../contracts/payment-gateway.contract';
import { PAYMENTS_ERROR_MESSAGES } from '../constants/payments.constants';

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
  async refundPayment(paymentId: number): Promise<boolean> {
    const [payment] = await this.db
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
      const outcome = await this.db.transaction(async (tx) => {
        const [updated] = await tx
          .update(payments)
          .set({ status: PAYMENT_STATUS.REFUNDED, refundedAt: sql`now()` })
          .where(and(eq(payments.paymentId, paymentId), eq(payments.status, PAYMENT_STATUS.PAID)))
          .returning({ orderId: payments.orderId });

        if (!updated) {
          return { updated: false, notifications: [] };
        }

        const [order] = await tx
          .select({ clientId: orders.clientId })
          .from(orders)
          .where(eq(orders.orderId, updated.orderId))
          .limit(SINGLE_ROW_LIMIT);

        if (!order) {
          return { updated: true, notifications: [] };
        }

        const template = NOTIFICATION_EVENT_TEMPLATES[NOTIFICATION_EVENT_TYPE.PAYMENT_REFUNDED];
        const notifications = await this.notifications.createInTx(tx, {
          userId: order.clientId,
          category: NOTIFICATION_CATEGORY.PAYMENTS,
          eventType: NOTIFICATION_EVENT_TYPE.PAYMENT_REFUNDED,
          title: template.title,
          body: template.body(updated.orderId),
          payload: { orderId: updated.orderId, paymentId },
          eventKey: `payment_refunded:${paymentId}`,
        });

        return { updated: true, notifications };
      });

      if (outcome.updated) {
        this.notifications.publish(outcome.notifications);
        this.logger.log(`Payment ${paymentId} refunded`);
        isRefunded = true;
      }
    }

    return isRefunded;
  }

  // Returns all paid payments of an order, the number of refunded payments is the result.
  async refundOrderPayments(orderId: number): Promise<number> {
    const paid = await this.db
      .select({ paymentId: payments.paymentId })
      .from(payments)
      .where(and(eq(payments.orderId, orderId), eq(payments.status, PAYMENT_STATUS.PAID)));
    let refundedCount = 0;

    for (const { paymentId } of paid) {
      if (await this.refundPayment(paymentId)) {
        refundedCount += 1;
      }
    }

    return refundedCount;
  }
}
