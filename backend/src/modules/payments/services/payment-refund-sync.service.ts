import { Inject, Injectable, Logger } from '@nestjs/common';
import type { OrderTransaction } from '@/common/database/order-status-transition';
import { PAYMENT_REFUND_STATUS } from '@/common/enums/payment-refund-status.enum';
import { DRIZZLE } from '@/database/database.constants';
import type { Database, Transaction } from '@/database/database.module';
import { NotificationsService } from '@/modules/notifications/services/notifications.service';
import { ServiceFailuresService } from '@/modules/service-failures/services/service-failures.service';
import { OrderTransactionsService } from '@/modules/tracking/services/order-transactions.service';
import { addOrderTransactionNotifications } from '@/modules/tracking/utils/order-transaction-context';
import type { GatewayRefund, RefundProcessingOutcome } from '../types/payments.types';
import { persistNonSucceededRefundInTx } from '../utils/refund-non-succeeded-persistence';
import { cancelSoleActiveOrderInTx } from '../utils/refund-order-cancel';
import { resolveBlockedRefundOutcome } from '../utils/refund-outcome-summary';
import {
  lockPaymentForRefund,
  persistSucceededRefundInTx,
  type PersistRefundResult,
} from '../utils/refund-persistence';
import { recordRefundSideEffects } from '../utils/refund-side-effects';

export type ApplyRefundOptions = {
  orderTx?: OrderTransaction;
  eventCreatedAt?: Date;
  expectedClaimAt?: Date;
  now?: Date;
  allowCancelActiveOrder?: boolean;
};

const EMPTY_EFFECTS = {
  notification: null,
  failureCode: null,
  failureSummary: null,
  discrepancySummary: null,
} as const;

@Injectable()
export class PaymentRefundSyncService {
  private readonly logger = new Logger(PaymentRefundSyncService.name);

  constructor(
    @Inject(DRIZZLE) private readonly db: Database,
    private readonly notifications: NotificationsService,
    private readonly failures: ServiceFailuresService,
    private readonly orderTransactions: OrderTransactionsService,
  ) {}

  async applyValidatedRefund(
    paymentId: number,
    refund: GatewayRefund,
    options: ApplyRefundOptions = {},
  ): Promise<RefundProcessingOutcome> {
    if (options.orderTx) {
      return this.applyWithOrderTx(options.orderTx, paymentId, refund, options);
    }

    if (options.allowCancelActiveOrder && refund.status === PAYMENT_REFUND_STATUS.SUCCEEDED) {
      return this.applyWithOrderCancellation(paymentId, refund, options);
    }

    const result = await this.db.transaction(async (tx) => {
      const persisted = await this.applyInTx(tx, paymentId, refund, options);
      const notifications = persisted.notification
        ? await this.notifications.createInTx(tx, persisted.notification)
        : [];

      return { persisted, notifications };
    });

    if (result.notifications.length > 0) {
      this.notifications.publish(result.notifications);
    }
    recordRefundSideEffects(this.logger, this.failures, paymentId, result.persisted);

    return result.persisted.outcome;
  }

  private async applyWithOrderTx(
    orderTx: OrderTransaction,
    paymentId: number,
    refund: GatewayRefund,
    options: ApplyRefundOptions,
  ): Promise<RefundProcessingOutcome> {
    const persisted = await this.applyInTx(orderTx.tx, paymentId, refund, options);

    if (persisted.notification) {
      addOrderTransactionNotifications(orderTx, [persisted.notification]);
    }

    recordRefundSideEffects(this.logger, this.failures, paymentId, persisted);

    return persisted.outcome;
  }

  private async applyWithOrderCancellation(
    paymentId: number,
    refund: GatewayRefund,
    options: ApplyRefundOptions,
  ): Promise<RefundProcessingOutcome> {
    const persisted = await this.orderTransactions.run(async (orderTx) => {
      await cancelSoleActiveOrderInTx(orderTx, paymentId);

      const next = await this.applyInTx(orderTx.tx, paymentId, refund, options);

      if (next.notification) {
        addOrderTransactionNotifications(orderTx, [next.notification]);
      }

      return next;
    });

    recordRefundSideEffects(this.logger, this.failures, paymentId, persisted);

    return persisted.outcome;
  }

  private async applyInTx(
    tx: Transaction,
    paymentId: number,
    refund: GatewayRefund,
    options: ApplyRefundOptions,
  ): Promise<PersistRefundResult> {
    const now = options.now ?? new Date();
    const current = await lockPaymentForRefund(tx, paymentId);
    const blocked = resolveBlockedRefundOutcome(
      current,
      refund.status,
      options.eventCreatedAt,
      options.expectedClaimAt,
    );

    if (blocked !== null || !current) {
      return { outcome: blocked ?? 'skipped', ...EMPTY_EFFECTS };
    }

    if (refund.status === PAYMENT_REFUND_STATUS.SUCCEEDED) {
      this.logger.log(`Payment ${paymentId} refunded`);

      return persistSucceededRefundInTx(tx, paymentId, current, refund, {
        now,
        eventCreatedAt: options.eventCreatedAt,
        allowCancelActiveOrder: options.allowCancelActiveOrder,
      });
    }

    return persistNonSucceededRefundInTx(tx, paymentId, refund, {
      now,
      eventCreatedAt: options.eventCreatedAt,
    });
  }
}
