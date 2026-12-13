import { Injectable, Logger } from '@nestjs/common';
import { Interval } from '@nestjs/schedule';
import { describeError } from '@/common/utils/describe-error';
import { PAID_ORDER_EXPIRATION_INTERVAL_MS } from '../constants/orders.constants';
import { PaidOrderExpirationService } from '../services/paid-order-expiration.service';

@Injectable()
export class PaidOrderExpirationJob {
  private readonly logger = new Logger(PaidOrderExpirationJob.name);
  private isRunning = false;

  constructor(private readonly paidOrderExpiration: PaidOrderExpirationService) {}

  @Interval(PAID_ORDER_EXPIRATION_INTERVAL_MS)
  async runScheduled(now: Date = new Date()): Promise<void> {
    if (this.isRunning) {
      return;
    }

    this.isRunning = true;

    try {
      await this.paidOrderExpiration.expireEligible(now);
    } catch (error) {
      this.logger.error(`Expiring unassigned paid orders failed: ${describeError(error)}`);
    } finally {
      this.isRunning = false;
    }
  }
}
