import { Injectable, Logger } from '@nestjs/common';
import { Interval } from '@nestjs/schedule';
import { describeError } from '@/common/utils/describe-error';
import { PAYMENT_RECONCILIATION_INTERVAL_MS } from '../constants/payments.constants';
import { PaymentReconciliationService } from '../services/payment-reconciliation.service';

@Injectable()
export class PaymentReconciliationJob {
  private readonly logger = new Logger(PaymentReconciliationJob.name);
  private isRunning = false;

  constructor(private readonly reconciliation: PaymentReconciliationService) {}

  @Interval(PAYMENT_RECONCILIATION_INTERVAL_MS)
  async runScheduled(now: Date = new Date()): Promise<void> {
    if (this.isRunning) {
      return;
    }

    this.isRunning = true;

    try {
      const summary = await this.reconciliation.reconcileScheduled(now);

      if (summary.processedCount > 0 || summary.failedCount > 0) {
        this.logger.log(
          `Reconciled ${summary.processedCount} payments across ${summary.orderCount} orders (confirmed=${summary.confirmedCount}, pending=${summary.pendingCount}, failed=${summary.failedCount})`,
        );
      }
    } catch (error) {
      this.logger.error(`Scheduled payment reconciliation failed: ${describeError(error)}`);
    } finally {
      this.isRunning = false;
    }
  }
}
