import { Inject, Injectable, InternalServerErrorException, Logger } from '@nestjs/common';
import type { OrderTransaction } from '@/common/database/order-status-transition';
import { PAYMENT_REFUND_STATUS } from '@/common/enums/payment-refund-status.enum';
import { PAYMENT_STATUS } from '@/common/enums/payment-status.enum';
import { DRIZZLE } from '@/database/database.constants';
import type { Database } from '@/database/database.module';
import { PaymentGateway } from '../contracts/payment-gateway.contract';
import { PAYMENTS_ERROR_MESSAGES, REFUND_FAILURE_CODES } from '../constants/payments.constants';
import type {
  OrderRefund,
  ProcessRefundOptions,
  RefundProcessingOutcome,
} from '../types/payments.types';
import {
  loadOrderPaidPaymentIds,
  loadRefundTargetPayment,
  resolveGatewayRefund,
} from '../utils/refund-gateway-lookup';
import { summarizeOrderRefundOutcomes } from '../utils/refund-outcome-summary';
import { validateRefundForPayment } from '../utils/refund-validation';
import { PaymentRefundSyncService } from './payment-refund-sync.service';
import { PaymentRefundTrackingService } from './payment-refund-tracking.service';

export type { ProcessRefundOptions };

@Injectable()
export class PaymentRefundService {
  private readonly logger = new Logger(PaymentRefundService.name);

  constructor(
    @Inject(DRIZZLE) private readonly db: Database,
    private readonly gateway: PaymentGateway,
    private readonly sync: PaymentRefundSyncService,
    private readonly tracking: PaymentRefundTrackingService,
  ) {}

  async refundPayment(paymentId: number, orderTx?: OrderTransaction): Promise<boolean> {
    const outcome = await this.processRefund(paymentId, { orderTx, throwOnTransientFailure: true });
    return outcome === 'refunded';
  }

  async escalateAmbiguousSettlement(
    paymentId: number,
    orderId: number,
    now: Date = new Date(),
    expectedClaimAt?: Date,
  ): Promise<void> {
    const reason = `ambiguous_settlement:order=${orderId}`;
    await this.tracking.escalateDiscrepancy(
      paymentId,
      REFUND_FAILURE_CODES.AMBIGUOUS_SETTLEMENT,
      reason,
      now,
      undefined,
      expectedClaimAt,
    );
  }

  async processRefund(
    paymentId: number,
    options: ProcessRefundOptions = {},
  ): Promise<RefundProcessingOutcome> {
    const payment = await loadRefundTargetPayment(this.db, paymentId, options.orderTx);
    if (!payment || payment.status !== PAYMENT_STATUS.PAID) {
      return 'skipped';
    }
    if (
      options.expectedClaimAt &&
      payment.refundLastCheckedAt?.getTime() !== options.expectedClaimAt.getTime()
    ) {
      return 'skipped';
    }
    if (
      payment.refundRequiresReview ||
      payment.refundStatus === PAYMENT_REFUND_STATUS.FAILED ||
      payment.refundStatus === PAYMENT_REFUND_STATUS.CANCELED
    ) {
      return 'failed';
    }
    return payment.stripePaymentId
      ? this.executeRefund(payment, payment.stripePaymentId, options)
      : this.handleMissingPaymentRef(paymentId, options);
  }

  async refundOrderPayments(orderId: number, orderTx?: OrderTransaction): Promise<number> {
    return (await this.collectOrderRefundOutcomes(orderId, orderTx)).filter((o) => o === 'refunded')
      .length;
  }

  async refundOrderPaymentsSummary(
    orderId: number,
    orderTx?: OrderTransaction,
  ): Promise<OrderRefund> {
    return summarizeOrderRefundOutcomes(await this.collectOrderRefundOutcomes(orderId, orderTx));
  }

  private async collectOrderRefundOutcomes(orderId: number, orderTx?: OrderTransaction) {
    const outcomes: RefundProcessingOutcome[] = [];
    for (const paymentId of await loadOrderPaidPaymentIds(this.db, orderId, orderTx)) {
      outcomes.push(
        await this.processRefund(paymentId, { orderTx, throwOnTransientFailure: true }),
      );
    }
    return outcomes;
  }

  private async handleMissingPaymentRef(
    paymentId: number,
    options: ProcessRefundOptions,
  ): Promise<RefundProcessingOutcome> {
    this.logger.error(`Paid payment ${paymentId} has no payment reference`);
    if (options.orderTx) {
      throw new InternalServerErrorException(PAYMENTS_ERROR_MESSAGES.REFUND_FAILED);
    }
    await this.tracking.escalateDiscrepancy(
      paymentId,
      REFUND_FAILURE_CODES.MISSING_PAYMENT_REF,
      'missing_payment_ref',
      options.now,
    );
    return 'failed';
  }

  private async executeRefund(
    payment: Parameters<typeof validateRefundForPayment>[0] & {
      paymentId: number;
      refundInitiatedAt: Date | null;
    },
    paymentRef: string,
    options: ProcessRefundOptions,
  ): Promise<RefundProcessingOutcome> {
    const now = options.now ?? new Date();
    const fetched = await resolveGatewayRefund(this.gateway, this.tracking, payment, paymentRef, {
      ...options,
      now,
    });
    if (fetched.kind === 'done') {
      return fetched.outcome;
    }

    const validation = validateRefundForPayment(payment, fetched.refund);
    if (!validation.ok) {
      await this.tracking.escalateDiscrepancy(
        payment.paymentId,
        validation.code,
        validation.message,
        now,
        options.orderTx?.tx,
        options.expectedClaimAt,
      );
      return 'failed';
    }

    return this.sync.applyValidatedRefund(payment.paymentId, validation.refund, {
      orderTx: options.orderTx,
      now,
      allowCancelActiveOrder: options.allowCancelActiveOrder,
      expectedClaimAt: options.expectedClaimAt,
    });
  }
}
