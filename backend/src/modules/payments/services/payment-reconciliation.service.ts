import { Inject, Injectable, Logger } from '@nestjs/common';
import { ORDER_STATUS } from '@/common/enums/order-status.enum';
import { PAYMENT_STATUS } from '@/common/enums/payment-status.enum';
import { describeError } from '@/common/utils/describe-error';
import { DRIZZLE } from '@/database/database.constants';
import type { Database } from '@/database/database.module';
import { PAYMENT_RECONCILIATION_BATCH_SIZE } from '../constants/payments.constants';
import type { ReconciliationSummary } from '../types/payments.types';
import { claimPaymentForReconciliation } from '../utils/reconciliation-claim';
import {
  type ClaimedReconcileCandidate,
  fetchManualReconciliationIds,
  fetchScheduledReconciliationIds,
} from '../utils/reconciliation-queries';
import {
  applyPaidReconciliationOutcome,
  applyPendingReconciliationOutcome,
  createEmptyReconciliationSummary,
} from '../utils/reconciliation-runner';
import { PaymentCancellationService } from './payment-cancellation.service';
import { PaymentRefundService } from './payment-refund.service';

@Injectable()
export class PaymentReconciliationService {
  private readonly logger = new Logger(PaymentReconciliationService.name);

  constructor(
    @Inject(DRIZZLE) private readonly db: Database,
    private readonly cancellation: PaymentCancellationService,
    private readonly refunds: PaymentRefundService,
  ) {}

  async reconcileScheduled(now: Date = new Date()): Promise<ReconciliationSummary> {
    const summary = createEmptyReconciliationSummary();
    const orderIds = new Set<number>();
    const ids = await fetchScheduledReconciliationIds(
      this.db,
      now,
      PAYMENT_RECONCILIATION_BATCH_SIZE,
    );

    await this.processIds(ids, now, false, summary, orderIds);
    summary.orderCount = orderIds.size;

    return summary;
  }

  async reconcileCancelledOrders(now: Date = new Date()): Promise<ReconciliationSummary> {
    const summary = createEmptyReconciliationSummary();
    const orderIds = new Set<number>();
    let afterPaymentId = 0;

    while (true) {
      const ids = await fetchManualReconciliationIds(
        this.db,
        afterPaymentId,
        now,
        PAYMENT_RECONCILIATION_BATCH_SIZE,
      );

      if (ids.length === 0) {
        break;
      }

      await this.processIds(ids, now, true, summary, orderIds);
      afterPaymentId = ids[ids.length - 1];

      if (ids.length < PAYMENT_RECONCILIATION_BATCH_SIZE) {
        break;
      }
    }

    summary.orderCount = orderIds.size;

    return summary;
  }

  private async processIds(
    ids: readonly number[],
    now: Date,
    ignoreRetrySchedule: boolean,
    summary: ReconciliationSummary,
    orderIds: Set<number>,
  ): Promise<void> {
    const failedOrders = new Set<number>();

    for (const paymentId of ids) {
      const candidate = await claimPaymentForReconciliation(this.db, paymentId, {
        now,
        ignoreRetrySchedule,
      });

      if (!candidate) {
        continue;
      }

      orderIds.add(candidate.orderId);

      try {
        await this.reconcileCandidate(candidate, now, summary, failedOrders);
      } catch (error) {
        summary.processedCount += 1;
        summary.failedCount += 1;
        failedOrders.add(candidate.orderId);
        this.logger.error(
          `Payment ${candidate.paymentId} of order ${candidate.orderId} was not reconciled: ${describeError(error)}`,
        );
      }
    }

    summary.failedOrderCount += failedOrders.size;
  }

  private async reconcileCandidate(
    candidate: ClaimedReconcileCandidate,
    now: Date,
    summary: ReconciliationSummary,
    failedOrders: Set<number>,
  ): Promise<void> {
    if (candidate.ambiguousSettlement) {
      await this.refunds.escalateAmbiguousSettlement(
        candidate.paymentId,
        candidate.orderId,
        now,
        candidate.claimAt,
      );
      summary.processedCount += 1;
      summary.failedCount += 1;
      failedOrders.add(candidate.orderId);
      return;
    }

    if (candidate.status === PAYMENT_STATUS.PENDING) {
      const result = await this.cancellation.reconcilePendingPayment(
        candidate,
        now,
        undefined,
        candidate.claimAt,
      );
      applyPendingReconciliationOutcome(summary, candidate.orderId, failedOrders, result);
      return;
    }

    const canCreateRefund =
      candidate.orderStatus === ORDER_STATUS.CANCELLED ||
      candidate.orderStatus === ORDER_STATUS.REJECTED ||
      candidate.isDuplicatePaid;
    const outcome = await this.refunds.processRefund(candidate.paymentId, {
      checkExistingRefunds: true,
      allowCreateRefund: canCreateRefund,
      throwOnTransientFailure: false,
      allowCancelActiveOrder: !canCreateRefund,
      expectedClaimAt: candidate.claimAt,
      now,
    });
    applyPaidReconciliationOutcome(summary, candidate.orderId, failedOrders, outcome);
  }
}
