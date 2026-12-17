import { Logger } from '@nestjs/common';
import type { PaidOrderExpirationService } from '../services/paid-order-expiration.service';
import { PaidOrderExpirationJob } from './paid-order-expiration.job';

const NOW = new Date('2026-10-30T10:30:00.000Z');

describe('PaidOrderExpirationJob', () => {
  const logError = jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);

  beforeEach(() => {
    logError.mockClear();
  });

  afterAll(() => {
    logError.mockRestore();
  });

  it('should prevent overlapping expiration runs', async () => {
    let release!: () => void;
    const expireEligible = jest.fn(
      () =>
        new Promise<number>((resolve) => {
          release = () => resolve(1);
        }),
    );
    const job = new PaidOrderExpirationJob({
      expireEligible,
    } as unknown as PaidOrderExpirationService);

    const first = job.runScheduled(NOW);
    const second = job.runScheduled(NOW);

    expect(expireEligible).toHaveBeenCalledTimes(1);
    expect(expireEligible).toHaveBeenCalledWith(NOW);
    release();
    await Promise.all([first, second]);
  });

  it('should release running guard and log when expiration throws', async () => {
    const expireEligible = jest
      .fn()
      .mockRejectedValueOnce(new Error('db down'))
      .mockResolvedValueOnce(0);
    const job = new PaidOrderExpirationJob({
      expireEligible,
    } as unknown as PaidOrderExpirationService);

    await job.runScheduled(NOW);
    await job.runScheduled(NOW);

    expect(logError).toHaveBeenCalledTimes(1);
    expect(expireEligible).toHaveBeenCalledTimes(2);
  });
});
