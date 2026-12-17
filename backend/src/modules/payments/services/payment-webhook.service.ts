import {
  Injectable,
  Logger,
  ServiceUnavailableException,
  BadRequestException,
} from '@nestjs/common';
import {
  type OrderTransaction,
  transitionOrderStatus,
} from '@/common/database/order-status-transition';
import { isLockConflict } from '@/common/database/lock-conflict';
import { ORDER_STATUS } from '@/common/enums/order-status.enum';
import { OrderTransactionsService } from '@/modules/tracking/services/order-transactions.service';
import { addOrderTransactionNotifications } from '@/modules/tracking/utils/order-transaction-context';
import { PAYMENT_EVENT, PAYMENTS_ERROR_MESSAGES } from '../constants/payments.constants';
import { PaymentGateway } from '../contracts/payment-gateway.contract';
import type { PaidEvent } from '../types/payments.types';
import {
  buildPaymentSucceededNotification,
  cancelLatePendingOrder,
  isValidPaymentCurrency,
  lockOrderForPaidEvent,
  toPaidSettlement,
} from '../utils/paid-session';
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
    const order = await lockOrderForPaidEvent(orderTx.tx, event.orderId);
    if (!order) {
      return;
    }

    const postLockNow = new Date();
    const effectivePaidAt =
      event.paidAt && event.paidAt.getTime() < postLockNow.getTime() ? event.paidAt : postLockNow;
    const payment = await this.settlement.markPaid(
      toPaidSettlement(event, effectivePaidAt),
      orderTx.tx,
    );

    if (!payment || order.status !== ORDER_STATUS.PENDING) {
      return;
    }

    const lateOutcome = await cancelLatePendingOrder(
      orderTx,
      order,
      payment.paymentId,
      effectivePaidAt,
      postLockNow,
    );
    if (lateOutcome !== null) {
      this.logger.warn(`Order ${payment.orderId} late payment outcome: ${lateOutcome}`);
      return;
    }

    await this.moveOrderToModeration(
      orderTx,
      order.clientId,
      payment,
      effectivePaidAt,
      postLockNow,
    );
  }

  private async moveOrderToModeration(
    orderTx: OrderTransaction,
    clientId: number,
    payment: { paymentId: number; orderId: number },
    paidAt: Date,
    now: Date,
  ): Promise<void> {
    const moved = await transitionOrderStatus(orderTx, {
      orderId: payment.orderId,
      from: ORDER_STATUS.PENDING,
      to: ORDER_STATUS.AWAITING_CONFIRMATION,
      changedBy: null,
      paidAt,
      settledPaymentId: payment.paymentId,
      now,
    });

    if (!moved) {
      return;
    }

    addOrderTransactionNotifications(orderTx, [
      buildPaymentSucceededNotification(clientId, payment),
    ]);

    this.logger.log(`Order ${moved.orderId} paid and awaiting moderation`);
  }
}
