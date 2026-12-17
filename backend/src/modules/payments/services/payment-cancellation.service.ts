import { Inject, Injectable, Logger } from '@nestjs/common';
import { and, asc, eq } from 'drizzle-orm';
import type { OrderTransaction } from '@/common/database/order-status-transition';
import { PAYMENT_STATUS } from '@/common/enums/payment-status.enum';
import { DRIZZLE } from '@/database/database.constants';
import type { Database } from '@/database/database.module';
import { payments } from '@/database/schema';
import { PENDING_PAYMENT_OUTCOME } from '../constants/payments.constants';
import { PaymentGateway } from '../contracts/payment-gateway.contract';
import type {
  OrderRefund,
  PendingPaymentOutcome,
  RefundProcessingOutcome,
} from '../types/payments.types';
import {
  expireCheckoutSessionSafely,
  type PendingPaymentRecord,
  type PendingReleaseResult,
  reconcileClosedCheckoutSession,
} from '../utils/pending-session-reconcile';
import { releaseAmbiguousSettlementHolds } from '../utils/ambiguous-review-release';
import { mergeOrderRefunds, summarizeOrderRefundOutcomes } from '../utils/refund-outcome-summary';
import { PaymentRefundService } from './payment-refund.service';
import { PaymentSettlementService } from './payment-settlement.service';

@Injectable()
export class PaymentCancellationService {
  private readonly logger = new Logger(PaymentCancellationService.name);

  constructor(
    @Inject(DRIZZLE) private readonly db: Database,
    private readonly gateway: PaymentGateway,
    private readonly refunds: PaymentRefundService,
    private readonly settlement: PaymentSettlementService,
  ) {}

  async releaseOrderPayments(orderId: number, orderTx?: OrderTransaction): Promise<OrderRefund> {
    const pendingRefundEffects: RefundProcessingOutcome[] = [];

    for (const payment of await this.findPending(orderId, orderTx)) {
      const result = await this.reconcilePendingPayment(payment, undefined, orderTx);

      if (result.refundEffect) {
        pendingRefundEffects.push(result.refundEffect);
      }
    }

    await releaseAmbiguousSettlementHolds(orderTx?.tx ?? this.db, orderId);
    const paidRefund = await this.refunds.refundOrderPaymentsSummary(orderId, orderTx);

    return mergeOrderRefunds(summarizeOrderRefundOutcomes(pendingRefundEffects), paidRefund);
  }

  async releasePendingPayments(
    orderId: number,
    orderTx?: OrderTransaction,
  ): Promise<PendingPaymentOutcome[]> {
    const outcomes: PendingPaymentOutcome[] = [];

    for (const payment of await this.findPending(orderId, orderTx)) {
      outcomes.push(
        (await this.reconcilePendingPayment(payment, undefined, orderTx)).pendingOutcome,
      );
    }

    return outcomes;
  }

  reconcilePendingPayment(
    payment: PendingPaymentRecord,
    now: Date = new Date(),
    orderTx?: OrderTransaction,
    expectedClaimAt?: Date,
  ): Promise<PendingReleaseResult> {
    return this.releasePayment(payment, orderTx, now, expectedClaimAt);
  }

  private findPending(
    orderId: number,
    orderTx?: OrderTransaction,
  ): Promise<PendingPaymentRecord[]> {
    return (orderTx?.tx ?? this.db)
      .select({
        paymentId: payments.paymentId,
        orderId: payments.orderId,
        amountUsd: payments.amountUsd,
        checkoutSessionId: payments.checkoutSessionId,
      })
      .from(payments)
      .where(and(eq(payments.orderId, orderId), eq(payments.status, PAYMENT_STATUS.PENDING)))
      .orderBy(asc(payments.paymentId));
  }

  private async releasePayment(
    payment: PendingPaymentRecord,
    orderTx?: OrderTransaction,
    now: Date = new Date(),
    expectedClaimAt?: Date,
  ): Promise<PendingReleaseResult> {
    if (await expireCheckoutSessionSafely(this.gateway, this.logger, payment)) {
      await this.settlement.markFailed(payment.checkoutSessionId, orderTx?.tx);

      return { pendingOutcome: PENDING_PAYMENT_OUTCOME.FAILED, refundEffect: null };
    }

    return reconcileClosedCheckoutSession(
      {
        gateway: this.gateway,
        settlement: this.settlement,
        refunds: this.refunds,
        logger: this.logger,
      },
      payment,
      orderTx,
      now,
      expectedClaimAt,
    );
  }
}
