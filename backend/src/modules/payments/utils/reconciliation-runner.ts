import { Logger } from '@nestjs/common';
import { PENDING_PAYMENT_OUTCOME } from '../constants/payments.constants';
import type { PaymentReconciliationService } from '../services/payment-reconciliation.service';
import type { ReconciliationSummary, RefundProcessingOutcome } from '../types/payments.types';
import type { PendingReleaseResult } from './pending-session-reconcile';

export function createEmptyReconciliationSummary(): ReconciliationSummary {
  return {
    orderCount: 0,
    failedOrderCount: 0,
    processedCount: 0,
    confirmedCount: 0,
    pendingCount: 0,
    skippedCount: 0,
    failedCount: 0,
    outcomes: {
      [PENDING_PAYMENT_OUTCOME.FAILED]: 0,
      [PENDING_PAYMENT_OUTCOME.REFUNDED]: 0,
      [PENDING_PAYMENT_OUTCOME.LEFT_PENDING]: 0,
    },
  };
}

export function applyPendingReconciliationOutcome(
  summary: ReconciliationSummary,
  orderId: number,
  failedOrders: Set<number>,
  result: PendingReleaseResult,
): void {
  summary.processedCount += 1;
  summary.outcomes[result.pendingOutcome] += 1;

  if (result.pendingOutcome === PENDING_PAYMENT_OUTCOME.REFUNDED) {
    summary.confirmedCount += 1;
  } else if (result.refundEffect === 'failed') {
    summary.failedCount += 1;
    failedOrders.add(orderId);
  } else if (result.pendingOutcome === PENDING_PAYMENT_OUTCOME.LEFT_PENDING) {
    summary.pendingCount += 1;
  }
}

export function applyPaidReconciliationOutcome(
  summary: ReconciliationSummary,
  orderId: number,
  failedOrders: Set<number>,
  outcome: RefundProcessingOutcome,
): void {
  summary.processedCount += 1;

  if (outcome === 'refunded') {
    summary.outcomes.refunded += 1;
    summary.confirmedCount += 1;
  } else if (outcome === 'pending' || outcome === 'requires_action') {
    summary.outcomes.left_pending += 1;
    summary.pendingCount += 1;
  } else if (outcome === 'failed') {
    summary.failedCount += 1;
    failedOrders.add(orderId);
  } else {
    summary.skippedCount += 1;
  }
}

export async function runPaymentReconciliation(
  reconciler: PaymentReconciliationService,
): Promise<number> {
  const summary = await reconciler.reconcileCancelledOrders();

  Logger.log(`Orders with reconciled payments: ${summary.orderCount}`, 'Reconcile');
  Logger.log(
    `Summary: processed=${summary.processedCount}, confirmed=${summary.confirmedCount}, pending=${summary.pendingCount}, skipped=${summary.skippedCount}, failed=${summary.failedCount}`,
    'Reconcile',
  );
  Logger.log(`Payments by outcome: ${JSON.stringify(summary.outcomes)}`, 'Reconcile');
  Logger.log(`Orders not reconciled: ${summary.failedOrderCount}`, 'Reconcile');

  return summary.failedOrderCount > 0 ? 1 : 0;
}
