import { Logger } from '@nestjs/common';
import type { PaymentReconciliationService } from '../services/payment-reconciliation.service';
import { PaymentReconciliationJob } from './payment-reconciliation.job';

describe('PaymentReconciliationJob', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('should skip overlapping runs while a previous reconciliation tick is still in progress', async () => {
    jest.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
    let releaseFirst!: () => void;
    const firstTick = new Promise<void>((resolve) => {
      releaseFirst = resolve;
    });
    const reconcileScheduled = jest.fn(async () => {
      await firstTick;

      return {
        orderCount: 1,
        failedOrderCount: 0,
        processedCount: 1,
        confirmedCount: 1,
        pendingCount: 0,
        skippedCount: 0,
        failedCount: 0,
        outcomes: { failed: 0, refunded: 1, left_pending: 0 },
      };
    });
    const job = new PaymentReconciliationJob({
      reconcileScheduled,
    } as unknown as PaymentReconciliationService);

    const firstPromise = job.runScheduled();
    await job.runScheduled();
    expect(reconcileScheduled).toHaveBeenCalledTimes(1);

    releaseFirst();
    await firstPromise;
    await job.runScheduled();
    expect(reconcileScheduled).toHaveBeenCalledTimes(2);
  });
});
