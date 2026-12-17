import { Inject, Injectable, Logger } from '@nestjs/common';
import { asc, eq, or } from 'drizzle-orm';
import { SINGLE_ROW_LIMIT } from '@/common/constants/database.constants';
import { ORDER_STATUS } from '@/common/enums/order-status.enum';
import { PAYMENT_STATUS } from '@/common/enums/payment-status.enum';
import { DRIZZLE } from '@/database/database.constants';
import type { Database } from '@/database/database.module';
import { orders, payments } from '@/database/schema';
import { REFUND_FAILURE_CODES } from '../constants/payments.constants';
import { PaymentGateway } from '../contracts/payment-gateway.contract';
import type { RefundEvent } from '../types/payments.types';
import { shouldIgnoreStaleWebhook, validateRefundForPayment } from '../utils/refund-validation';
import { resolveOrEscalateExcessPayments } from '../utils/settled-payment-resolution';
import { PaymentRefundSyncService } from './payment-refund-sync.service';
import { PaymentRefundTrackingService } from './payment-refund-tracking.service';
import { PaymentRefundService } from './payment-refund.service';

function isRefundableOrderStatus(status: string): boolean {
  return status === ORDER_STATUS.CANCELLED || status === ORDER_STATUS.REJECTED;
}

@Injectable()
export class PaymentRefundWebhookService {
  private readonly logger = new Logger(PaymentRefundWebhookService.name);

  constructor(
    @Inject(DRIZZLE) private readonly db: Database,
    private readonly gateway: PaymentGateway,
    private readonly refunds: PaymentRefundService,
    private readonly sync: PaymentRefundSyncService,
    private readonly tracking: PaymentRefundTrackingService,
  ) {}

  async handle(event: RefundEvent): Promise<void> {
    const payment = await this.findPaymentForRefund(event);

    if (!payment) {
      this.logger.warn(`Ignored refund webhook ${event.eventType}: matching payment not found`);
      return;
    }

    const validation = validateRefundForPayment(payment, event.refund);

    if (!validation.ok) {
      await this.tracking.escalateDiscrepancy(
        payment.paymentId,
        validation.code,
        validation.message,
      );
      return;
    }

    const decision = shouldIgnoreStaleWebhook(payment, event);

    if (decision === 'ignore') {
      return;
    }

    let authoritative = validation.refund;

    if (decision === 'ambiguous') {
      authoritative = await this.gateway.getRefund(event.refund.refundId);
      const recheck = validateRefundForPayment(payment, authoritative);

      if (!recheck.ok) {
        await this.tracking.escalateDiscrepancy(payment.paymentId, recheck.code, recheck.message);
        return;
      }

      authoritative = recheck.refund;
    }

    await this.sync.applyValidatedRefund(payment.paymentId, authoritative, {
      eventCreatedAt: decision === 'ambiguous' ? undefined : event.eventCreatedAt,
      allowCancelActiveOrder: true,
    });
  }

  async refundExcessOrCancelled(sessionId: string): Promise<void> {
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
      return;
    }

    if (row.paymentStatus !== PAYMENT_STATUS.PAID) {
      if (
        row.paymentStatus === PAYMENT_STATUS.PENDING ||
        row.paymentStatus === PAYMENT_STATUS.FAILED
      ) {
        this.logger.warn(
          `Ignored paid event for session ${sessionId} due to mismatched order or amount`,
        );
      }
      return;
    }

    if (isRefundableOrderStatus(row.orderStatus)) {
      this.logger.warn(
        `Payment ${row.paymentId} arrived for a ${row.orderStatus} order, refunding`,
      );
      await this.refundPaymentSafely(row.paymentId);
      return;
    }

    await this.refundExcessOrderPayments(row.orderId);
  }

  private async refundPaymentSafely(paymentId: number): Promise<void> {
    await this.refunds.processRefund(paymentId, {
      checkExistingRefunds: true,
      throwOnTransientFailure: true,
    });
  }

  private async refundExcessOrderPayments(orderId: number): Promise<void> {
    const excessIds = await resolveOrEscalateExcessPayments(
      this.db,
      orderId,
      (id, code, msg) => this.tracking.escalateDiscrepancy(id, code, msg),
      REFUND_FAILURE_CODES.AMBIGUOUS_SETTLEMENT,
    );

    if (excessIds === null) {
      this.logger.warn(
        `Ambiguous historical settlement on order ${orderId}; refusing payment_id duplicate refund`,
      );
      return;
    }

    for (const paymentId of excessIds) {
      this.logger.warn(`Payment ${paymentId} is a second payment of order ${orderId}, refunding`);
      await this.refundPaymentSafely(paymentId);
    }
  }

  private async findPaymentForRefund(event: RefundEvent) {
    const condition = event.refund.paymentRef
      ? or(
          eq(payments.stripeRefundId, event.refund.refundId),
          eq(payments.stripePaymentId, event.refund.paymentRef),
        )
      : eq(payments.stripeRefundId, event.refund.refundId);
    const rows = await this.db
      .select({
        paymentId: payments.paymentId,
        status: payments.status,
        amountUsd: payments.amountUsd,
        stripePaymentId: payments.stripePaymentId,
        stripeRefundId: payments.stripeRefundId,
        refundStatus: payments.refundStatus,
        refundEventAt: payments.refundEventAt,
      })
      .from(payments)
      .where(condition)
      .orderBy(asc(payments.paymentId));

    return rows.find((row) => row.stripeRefundId === event.refund.refundId) ?? rows[0];
  }
}
