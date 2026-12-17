import { Inject, Injectable } from '@nestjs/common';
import { and, eq, inArray, sql } from 'drizzle-orm';
import { PAYMENT_STATUS } from '@/common/enums/payment-status.enum';
import { DRIZZLE } from '@/database/database.constants';
import type { Database, Transaction } from '@/database/database.module';
import { payments } from '@/database/schema';
import { formatMinorAmount } from '../utils/payment-amount';
import { isValidPaymentCurrency, isValidPaymentMinorAmount } from '../utils/paid-session';

export type PaidPaymentDetails = {
  sessionId: string;
  paymentRef: string;
  orderId: number;
  amountMinor: number;
  currency: string;
  paidAt?: Date;
};

// The changes of a payment that follow its session in the payment system, shared by the webhook and
// the reconciliation of a cancelled order. Each change is safe to repeat: a payment already settled
// is left alone.
@Injectable()
export class PaymentSettlementService {
  constructor(@Inject(DRIZZLE) private readonly db: Database) {}

  // A payment closed as failed is marked paid too: the payment system confirmed the money.
  // Returns the order of the payment, or nothing when the payment was already settled or mismatched.
  async markPaid(
    details: PaidPaymentDetails,
    executor: Database | Transaction = this.db,
  ): Promise<{ paymentId: number; orderId: number } | undefined> {
    if (
      !isValidPaymentCurrency(details.currency) ||
      !isValidPaymentMinorAmount(details.amountMinor)
    ) {
      return undefined;
    }

    const [payment] = await executor
      .update(payments)
      .set({
        status: PAYMENT_STATUS.PAID,
        stripePaymentId: details.paymentRef,
        paidAt: details.paidAt ?? sql`now()`,
      })
      .where(
        and(
          eq(payments.checkoutSessionId, details.sessionId),
          eq(payments.orderId, details.orderId),
          eq(payments.amountUsd, formatMinorAmount(details.amountMinor)),
          inArray(payments.status, [PAYMENT_STATUS.PENDING, PAYMENT_STATUS.FAILED]),
        ),
      )
      .returning({ paymentId: payments.paymentId, orderId: payments.orderId });

    return payment;
  }

  async markFailed(sessionId: string, executor: Database | Transaction = this.db): Promise<void> {
    await executor
      .update(payments)
      .set({ status: PAYMENT_STATUS.FAILED, refundNextRetryAt: null })
      .where(
        and(eq(payments.checkoutSessionId, sessionId), eq(payments.status, PAYMENT_STATUS.PENDING)),
      );
  }
}
