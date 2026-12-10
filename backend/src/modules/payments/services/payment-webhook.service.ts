import {
  BadRequestException,
  Inject,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { and, asc, eq } from 'drizzle-orm';
import { SINGLE_ROW_LIMIT } from '@/common/constants/database.constants';
import { isLockConflict } from '@/common/database/lock-conflict';
import {
  type OrderTransaction,
  transitionOrderStatus,
} from '@/common/database/order-status-transition';
import { NOTIFICATION_CATEGORY } from '@/common/enums/notification-category.enum';
import { NOTIFICATION_EVENT_TYPE } from '@/common/enums/notification-event-type.enum';
import { ORDER_STATUS } from '@/common/enums/order-status.enum';
import { PAYMENT_STATUS } from '@/common/enums/payment-status.enum';
import { DRIZZLE } from '@/database/database.constants';
import type { Database } from '@/database/database.module';
import { orders, payments } from '@/database/schema';
import { NOTIFICATION_EVENT_TEMPLATES } from '@/modules/notifications/constants/notification-texts.constants';
import { OrderTransactionsService } from '@/modules/tracking/services/order-transactions.service';
import { addOrderTransactionNotifications } from '@/modules/tracking/utils/order-transaction-context';
import { PaymentGateway } from '../contracts/payment-gateway.contract';
import { PaymentRefundService } from './payment-refund.service';
import { PaymentSettlementService } from './payment-settlement.service';
import {
  KEPT_PAID_PAYMENTS,
  PAYMENT_EVENT,
  PAYMENTS_ERROR_MESSAGES,
} from '../constants/payments.constants';
import type { PaidEvent } from '../types/payments.types';
import { isValidPaymentCurrency, toPaidSettlement } from '../utils/paid-session';

@Injectable()
export class PaymentWebhookService {
  private readonly logger = new Logger(PaymentWebhookService.name);

  constructor(
    @Inject(DRIZZLE) private readonly db: Database,
    private readonly gateway: PaymentGateway,
    private readonly refunds: PaymentRefundService,
    private readonly settlement: PaymentSettlementService,
    private readonly orderTransactions: OrderTransactionsService,
  ) {}

  async process(rawBody: Buffer | undefined, signature: string | undefined): Promise<void> {
    if (!rawBody || !signature) {
      throw new BadRequestException(PAYMENTS_ERROR_MESSAGES.INVALID_SIGNATURE);
    }

    const event = this.gateway.parseWebhook(rawBody, signature);

    if (event?.type === PAYMENT_EVENT.PAID) {
      await this.settlePaid(event);
    } else if (event?.type === PAYMENT_EVENT.EXPIRED) {
      await this.settlement.markFailed(event.sessionId);
    }
  }

  // Every step is safe to repeat, because the payment system resends an event until it gets a success.
  private async settlePaid(event: PaidEvent): Promise<void> {
    if (!isValidPaymentCurrency(event.currency)) {
      this.logger.warn(
        `Ignored paid event for session ${event.sessionId} with unexpected currency ${event.currency}`,
      );
      return;
    }

    try {
      await this.orderTransactions.run((orderTx) => this.confirmPaymentInTx(event, orderTx));
    } catch (error) {
      if (isLockConflict(error)) {
        this.logger.warn(`Payment webhook session ${event.sessionId} hit lock conflict, retrying`);
        throw new ServiceUnavailableException(PAYMENTS_ERROR_MESSAGES.GATEWAY_UNAVAILABLE);
      }

      throw error;
    }

    await this.refundIfNotNeeded(event.sessionId);
  }

  private async confirmPaymentInTx(event: PaidEvent, orderTx: OrderTransaction): Promise<void> {
    const payment = await this.settlement.markPaid(toPaidSettlement(event), orderTx.tx);

    if (!payment) {
      return;
    }

    const confirmed = await transitionOrderStatus(orderTx, {
      orderId: payment.orderId,
      from: ORDER_STATUS.PENDING,
      to: ORDER_STATUS.CONFIRMED,
      changedBy: null,
    });

    if (!confirmed) {
      return;
    }

    const [order] = await orderTx.tx
      .select({ clientId: orders.clientId })
      .from(orders)
      .where(eq(orders.orderId, confirmed.orderId))
      .limit(SINGLE_ROW_LIMIT);

    if (order) {
      const template = NOTIFICATION_EVENT_TEMPLATES[NOTIFICATION_EVENT_TYPE.PAYMENT_SUCCEEDED];

      addOrderTransactionNotifications(orderTx, [
        {
          userId: order.clientId,
          category: NOTIFICATION_CATEGORY.PAYMENTS,
          eventType: NOTIFICATION_EVENT_TYPE.PAYMENT_SUCCEEDED,
          title: template.title,
          body: template.body(payment.orderId),
          payload: { orderId: payment.orderId, paymentId: payment.paymentId },
          eventKey: `payment_paid:${payment.paymentId}`,
        },
      ]);
    }

    this.logger.log(`Order ${confirmed.orderId} confirmed by payment`);
  }

  // Money the order does not need goes back to the client: a payment for a cancelled order, and a
  // second payment of an order already paid. Of the paid payments of an order the earliest one is
  // kept, so a resent event makes the same choice; the refund itself has an idempotency key in the
  // payment system and changes only a paid payment, so it never happens twice.
  private async refundIfNotNeeded(sessionId: string): Promise<void> {
    const [row] = await this.db
      .select({
        paymentId: payments.paymentId,
        orderId: payments.orderId,
        paymentStatus: payments.status,
        orderStatus: orders.status,
      })
      .from(payments)
      .innerJoin(orders, eq(orders.orderId, payments.orderId))
      .where(eq(payments.checkoutSessionId, sessionId))
      .limit(SINGLE_ROW_LIMIT);

    if (!row) {
      this.logger.warn(`Payment event for an unknown session ${sessionId}`);
    } else if (
      row.paymentStatus === PAYMENT_STATUS.PENDING ||
      row.paymentStatus === PAYMENT_STATUS.FAILED
    ) {
      this.logger.warn(
        `Ignored paid event for session ${sessionId} due to mismatched order or amount`,
      );
    } else if (row.paymentStatus === PAYMENT_STATUS.PAID) {
      if (row.orderStatus === ORDER_STATUS.CANCELLED) {
        this.logger.warn(`Payment ${row.paymentId} arrived for a cancelled order, refunding`);
        await this.refunds.refundPayment(row.paymentId);
      } else {
        await this.refundExtraPayments(row.orderId);
      }
    }
  }

  // Every paid payment of the order but the earliest one goes back.
  private async refundExtraPayments(orderId: number): Promise<void> {
    const paid = await this.db
      .select({ paymentId: payments.paymentId })
      .from(payments)
      .where(and(eq(payments.orderId, orderId), eq(payments.status, PAYMENT_STATUS.PAID)))
      .orderBy(asc(payments.paymentId));

    for (const { paymentId } of paid.slice(KEPT_PAID_PAYMENTS)) {
      this.logger.warn(`Payment ${paymentId} is a second payment of order ${orderId}, refunding`);
      await this.refunds.refundPayment(paymentId);
    }
  }
}
