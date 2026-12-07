import { Injectable, Logger } from '@nestjs/common';
import { Interval } from '@nestjs/schedule';
import { describeError } from '@/common/utils/describe-error';
import { COURIER_AUTO_OFFLINE_RECONCILE_INTERVAL_MS } from '@/modules/couriers/constants/couriers.constants';
import { CourierAutoOfflineService } from '@/modules/couriers/services/courier-auto-offline.service';
import { StaleOffersService } from '../services/stale-offers.service';

@Injectable()
export class CourierAutoOfflineJob {
  private readonly logger = new Logger(CourierAutoOfflineJob.name);
  private isRunning = false;

  constructor(
    private readonly autoOffline: CourierAutoOfflineService,
    private readonly staleOffers: StaleOffersService,
  ) {}

  @Interval(COURIER_AUTO_OFFLINE_RECONCILE_INTERVAL_MS)
  async runScheduled(now: Date = new Date()): Promise<void> {
    if (this.isRunning) {
      return;
    }

    this.isRunning = true;

    try {
      const result = await this.autoOffline.reconcile(now);

      if (result.transitionedCount > 0) {
        await this.staleOffers.close(now);
      }
    } catch (error) {
      this.logger.error(`Courier auto-offline reconciliation failed: ${describeError(error)}`);
    } finally {
      this.isRunning = false;
    }
  }
}
