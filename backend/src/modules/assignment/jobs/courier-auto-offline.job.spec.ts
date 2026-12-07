import { Logger } from '@nestjs/common';
import type { CourierAutoOfflineService } from '@/modules/couriers/services/courier-auto-offline.service';
import type { StaleOffersService } from '../services/stale-offers.service';
import { CourierAutoOfflineJob } from './courier-auto-offline.job';

const NOW = new Date('2026-12-06T12:15:00.000Z');

describe('CourierAutoOfflineJob', () => {
  const logError = jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);

  beforeEach(() => {
    logError.mockClear();
  });

  afterAll(() => {
    logError.mockRestore();
  });

  it('should close stale offers when one or more couriers were transitioned offline', async () => {
    const reconcile = jest
      .fn()
      .mockResolvedValue({ transitionedCount: 2, courierProfileIds: [4, 7] });
    const close = jest.fn().mockResolvedValue(1);
    const job = new CourierAutoOfflineJob(
      { reconcile } as unknown as CourierAutoOfflineService,
      { close } as unknown as StaleOffersService,
    );

    await job.runScheduled(NOW);

    expect(reconcile).toHaveBeenCalledWith(NOW);
    expect(close).toHaveBeenCalledWith(NOW);
  });

  it('should avoid redundant offer closure when no courier was transitioned offline', async () => {
    const reconcile = jest
      .fn()
      .mockResolvedValue({ transitionedCount: 0, courierProfileIds: [] });
    const close = jest.fn();
    const job = new CourierAutoOfflineJob(
      { reconcile } as unknown as CourierAutoOfflineService,
      { close } as unknown as StaleOffersService,
    );

    await job.runScheduled(NOW);

    expect(close).not.toHaveBeenCalled();
  });

  it('should prevent overlapping runs while a reconciliation pass is still in progress', async () => {
    let release!: () => void;
    const reconcile = jest.fn(
      () =>
        new Promise((resolve) => {
          release = () => resolve({ transitionedCount: 0, courierProfileIds: [] });
        }),
    );
    const job = new CourierAutoOfflineJob(
      { reconcile } as unknown as CourierAutoOfflineService,
      { close: jest.fn() } as unknown as StaleOffersService,
    );

    const first = job.runScheduled(NOW);
    const second = job.runScheduled(NOW);

    expect(reconcile).toHaveBeenCalledTimes(1);
    release();
    await Promise.all([first, second]);
  });

  it('should log error and release running guard when reconciliation fails', async () => {
    const reconcile = jest.fn().mockRejectedValueOnce(new Error('db down')).mockResolvedValueOnce({
      transitionedCount: 0,
      courierProfileIds: [],
    });
    const job = new CourierAutoOfflineJob(
      { reconcile } as unknown as CourierAutoOfflineService,
      { close: jest.fn() } as unknown as StaleOffersService,
    );

    await job.runScheduled(NOW);
    await job.runScheduled(NOW);

    expect(logError).toHaveBeenCalledTimes(1);
    expect(reconcile).toHaveBeenCalledTimes(2);
  });
});
