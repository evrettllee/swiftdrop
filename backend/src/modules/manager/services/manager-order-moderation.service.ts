import { Injectable, Logger } from '@nestjs/common';
import { withLockConflict } from '@/common/database/lock-conflict';
import {
  type OrderTransaction,
  transitionOrderStatus,
} from '@/common/database/order-status-transition';
import { ORDER_STATUS } from '@/common/enums/order-status.enum';
import { describeError } from '@/common/utils/describe-error';
import { OrderDispatchService } from '@/modules/assignment/services/order-dispatch.service';
import { ORDER_REFUND } from '@/modules/payments/constants/payments.constants';
import { PaymentCancellationService } from '@/modules/payments/services/payment-cancellation.service';
import type { OrderRefund } from '@/modules/payments/types/payments.types';
import { OrderTransactionsService } from '@/modules/tracking/services/order-transactions.service';
import {
  MANAGER_MODERATION_MESSAGES,
  ORDER_NOT_CONFIRMABLE_CODE,
  ORDER_NOT_REJECTABLE_CODE,
} from '../constants/manager-moderation.constants';
import type { ConfirmedOrder, RejectedOrder } from '../types/manager-moderation.types';
import { conflict } from '../utils/assignable-order';
import {
  assertModerationWithinWindow,
  hasActivePaidPayment,
  lockModeratableOrder,
} from '../utils/moderatable-order';

export type ConfirmOrderRequest = { managerUserId: number; orderId: number; now?: Date };
export type RejectOrderRequest = ConfirmOrderRequest & { reason: string };

@Injectable()
export class ManagerOrderModerationService {
  private readonly logger = new Logger(ManagerOrderModerationService.name);

  constructor(
    private readonly orderTransactions: OrderTransactionsService,
    private readonly dispatcher: OrderDispatchService,
    private readonly paymentCancellation: PaymentCancellationService,
  ) {}

  async confirm({ managerUserId, orderId, now }: ConfirmOrderRequest): Promise<ConfirmedOrder> {
    await withLockConflict(
      () =>
        this.orderTransactions.run((orderTx) =>
          this.confirmInTransaction(orderTx, managerUserId, orderId, now),
        ),
      MANAGER_MODERATION_MESSAGES.BUSY,
    );

    this.logger.log(`Manager ${managerUserId} confirmed order ${orderId}`);
    await this.dispatchNow(orderId, now);

    return { orderId, status: ORDER_STATUS.CONFIRMED };
  }

  async reject({
    managerUserId,
    orderId,
    reason,
    now,
  }: RejectOrderRequest): Promise<RejectedOrder> {
    await withLockConflict(
      () =>
        this.orderTransactions.run((orderTx) =>
          this.rejectInTransaction(orderTx, managerUserId, orderId, reason, now),
        ),
      MANAGER_MODERATION_MESSAGES.BUSY,
    );

    const refund = await this.releaseRefundSafely(orderId);
    this.logger.log(`Manager ${managerUserId} rejected order ${orderId}, refund ${refund}`);

    return { orderId, status: ORDER_STATUS.REJECTED, refund };
  }

  private async confirmInTransaction(
    orderTx: OrderTransaction,
    managerUserId: number,
    orderId: number,
    explicitNow?: Date,
  ): Promise<void> {
    const { paidAt, settledPaymentId } = await lockModeratableOrder(
      orderTx,
      orderId,
      ORDER_NOT_CONFIRMABLE_CODE,
      MANAGER_MODERATION_MESSAGES.ORDER_NOT_CONFIRMABLE,
      explicitNow,
    );
    if (!(await hasActivePaidPayment(orderTx.tx, orderId, settledPaymentId))) {
      throw conflict(ORDER_NOT_CONFIRMABLE_CODE, MANAGER_MODERATION_MESSAGES.PAYMENT_REQUIRED);
    }

    const decisionNow = assertModerationWithinWindow(paidAt, explicitNow);
    const updated = await transitionOrderStatus(orderTx, {
      orderId,
      from: ORDER_STATUS.AWAITING_CONFIRMATION,
      to: ORDER_STATUS.CONFIRMED,
      changedBy: managerUserId,
      comment: null,
      now: decisionNow,
    });

    if (!updated) {
      throw conflict(ORDER_NOT_CONFIRMABLE_CODE, MANAGER_MODERATION_MESSAGES.ORDER_NOT_CONFIRMABLE);
    }
  }

  private async rejectInTransaction(
    orderTx: OrderTransaction,
    managerUserId: number,
    orderId: number,
    reason: string,
    explicitNow?: Date,
  ): Promise<void> {
    const { checkNow } = await lockModeratableOrder(
      orderTx,
      orderId,
      ORDER_NOT_REJECTABLE_CODE,
      MANAGER_MODERATION_MESSAGES.ORDER_NOT_REJECTABLE,
      explicitNow,
    );
    const updated = await transitionOrderStatus(orderTx, {
      orderId,
      from: ORDER_STATUS.AWAITING_CONFIRMATION,
      to: ORDER_STATUS.REJECTED,
      changedBy: managerUserId,
      comment: reason,
      now: checkNow,
    });

    if (!updated) {
      throw conflict(ORDER_NOT_REJECTABLE_CODE, MANAGER_MODERATION_MESSAGES.ORDER_NOT_REJECTABLE);
    }
  }

  private async dispatchNow(orderId: number, now?: Date): Promise<void> {
    try {
      await this.dispatcher.dispatch(orderId, now);
    } catch (error) {
      this.logger.error(`Dispatch of confirmed order ${orderId} failed: ${describeError(error)}`);
    }
  }

  private async releaseRefundSafely(orderId: number): Promise<OrderRefund> {
    try {
      return await this.paymentCancellation.releaseOrderPayments(orderId);
    } catch (error) {
      this.logger.error(
        `Refund of rejected order ${orderId} needs reconciliation: ${describeError(error)}`,
      );

      return ORDER_REFUND.PENDING;
    }
  }
}
