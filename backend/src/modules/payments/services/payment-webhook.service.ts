import {
  BadRequestException,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { eq } from 'drizzle-orm';
import { SINGLE_ROW_LIMIT } from '@/common/constants/database.constants';
import { isLockConflict } from '@/common/database/lock-conflict';
import {
  type OrderTransaction,
  transitionOrderStatus,
} from '@/common/database/order-status-transition';
import { NOTIFICATION_CATEGORY } from '@/common/enums/notification-category.enum';
import { NOTIFICATION_EVENT_TYPE } from '@/common/enums/notification-event-type.enum';
import { ORDER_STATUS } from '@/common/enums/order-status.enum';
import { orders } from '@/database/schema';
import { NOTIFICATION_EVENT_TEMPLATES } from '@/modules/notifications/constants/notification-texts.constants';
import { OrderTransactionsService } from '@/modules/tracking/services/order-transactions.service';
import { addOrderTransactionNotifications } from '@/modules/tracking/utils/order-transaction-context';
import { PAYMENT_EVENT, PAYMENTS_ERROR_MESSAGES } from '../constants/payments.constants';
import { PaymentGateway } from '../contracts/payment-gateway.contract';
import type { PaidEvent } from '../types/payments.types';
import { isValidPaymentCurrency, toPaidSettlement } from '../utils/paid-session';
import { PaymentRefundWebhookService } from './payment-refund-webhook.service';
import { PaymentSettlementService } from './payment-settlement.service';

@Injectable()
export class PaymentWebhookService {
  private readonly logger = new Logger(PaymentWebhookService.name);

  constructor(
    private readonly gateway: PaymentGateway,
    private readonly refundWebhook: PaymentRefundWebhookService,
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
    } else if (event?.type === PAYMENT_EVENT.REFUND) {
      await this.refundWebhook.handle(event);
    }
  }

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

    await this.refundWebhook.refundExcessOrCancelled(event.sessionId);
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
}
