import { Inject, Injectable, Logger } from '@nestjs/common';
import { and, eq, inArray, isNull, or, sql } from 'drizzle-orm';
import { PAYMENT_FIELD_LENGTH } from '@/common/constants/field-lengths.constants';
import { SERVICE_FAILURE_CODE } from '@/common/constants/service-failure-codes.constants';
import { PAYMENT_REFUND_STATUS } from '@/common/enums/payment-refund-status.enum';
import { PAYMENT_STATUS } from '@/common/enums/payment-status.enum';
import { SERVICE_NAME } from '@/common/enums/service-name.enum';
import { DRIZZLE } from '@/database/database.constants';
import type { Database, Transaction } from '@/database/database.module';
import { payments } from '@/database/schema';
import { ServiceFailuresService } from '@/modules/service-failures/services/service-failures.service';
import {
  PAYMENT_REFUND_MAX_TRANSIENT_ATTEMPTS,
  REFUND_FAILURE_CODES,
} from '../constants/payments.constants';
import {
  claimRefundInitiationInTx,
  type InitiationCheckOptions,
} from '../utils/refund-initiation-guard';
import { computeRefundNextRetryAt } from '../utils/refund-validation';

@Injectable()
export class PaymentRefundTrackingService {
  private readonly logger = new Logger(PaymentRefundTrackingService.name);

  constructor(
    @Inject(DRIZZLE) private readonly db: Database,
    private readonly failures: ServiceFailuresService,
  ) {}

  async markInitiationAttempted(
    paymentId: number,
    now: Date = new Date(),
    options: InitiationCheckOptions = {},
  ): Promise<boolean> {
    if (
      !options.expectedClaimAt &&
      !options.requireEligibleForNewRefund &&
      !options.requireFreshInitiation
    ) {
      const updated = await this.db
        .update(payments)
        .set({
          refundInitiatedAt: sql`coalesce(${payments.refundInitiatedAt}, ${now})`,
          refundLastCheckedAt: now,
        })
        .where(
          and(
            eq(payments.paymentId, paymentId),
            eq(payments.status, PAYMENT_STATUS.PAID),
            eq(payments.refundRequiresReview, false),
          ),
        )
        .returning({ paymentId: payments.paymentId });

      return updated.length > 0;
    }

    return claimRefundInitiationInTx(this.db, paymentId, now, options);
  }

  async recordTransientFailure(
    paymentId: number,
    now: Date = new Date(),
    expectedClaimAt?: Date,
  ): Promise<void> {
    const scope = and(
      eq(payments.paymentId, paymentId),
      eq(payments.status, PAYMENT_STATUS.PAID),
      eq(payments.refundRequiresReview, false),
      expectedClaimAt ? eq(payments.refundLastCheckedAt, expectedClaimAt) : undefined,
      or(
        isNull(payments.refundStatus),
        inArray(payments.refundStatus, [
          PAYMENT_REFUND_STATUS.PENDING,
          PAYMENT_REFUND_STATUS.REQUIRES_ACTION,
        ]),
      ),
    );
    const [updated] = await this.db
      .update(payments)
      .set({
        refundAttemptCount: sql`${payments.refundAttemptCount} + 1`,
        refundLastCheckedAt: expectedClaimAt ?? now,
      })
      .where(scope)
      .returning({ attempts: payments.refundAttemptCount });

    if (!updated) {
      return;
    }

    if (updated.attempts >= PAYMENT_REFUND_MAX_TRANSIENT_ATTEMPTS) {
      await this.escalateDiscrepancy(
        paymentId,
        REFUND_FAILURE_CODES.RETRY_EXHAUSTED,
        `retry_exhausted:${updated.attempts}`,
        now,
      );
      return;
    }

    await this.db
      .update(payments)
      .set({
        refundNextRetryAt: computeRefundNextRetryAt(updated.attempts, now),
        refundFailureCode: sql`coalesce(${payments.refundFailureCode}, ${REFUND_FAILURE_CODES.TRANSIENT_ERROR})`,
      })
      .where(scope);
  }

  async escalateDiscrepancy(
    paymentId: number,
    code: string,
    summary: string,
    now: Date = new Date(),
    executor: Database | Transaction = this.db,
    expectedClaimAt?: Date,
  ): Promise<void> {
    const [updated] = await executor
      .update(payments)
      .set({
        refundRequiresReview: true,
        refundNextRetryAt: null,
        refundLastCheckedAt: now,
        refundFailureCode: code,
        refundFailureMessage: summary.slice(0, PAYMENT_FIELD_LENGTH.REFUND_FAILURE_MESSAGE),
      })
      .where(
        and(
          eq(payments.paymentId, paymentId),
          eq(payments.status, PAYMENT_STATUS.PAID),
          expectedClaimAt ? eq(payments.refundLastCheckedAt, expectedClaimAt) : undefined,
        ),
      )
      .returning({ paymentId: payments.paymentId });

    if (updated) {
      this.logger.warn(`Refund discrepancy on payment ${paymentId}: ${code}`);
      void this.failures.record(
        SERVICE_NAME.STRIPE,
        SERVICE_FAILURE_CODE.stripe.REFUND_DISCREPANCY,
        `payment=${paymentId} code=${code}`,
      );
    }
  }
}
