import { type SQL } from 'drizzle-orm';
import { PgDialect } from 'drizzle-orm/pg-core';
import {
  AUTO_SEARCH_TIMEOUT_MS,
  MANUAL_ASSIGNMENT_DEADLINE_MS,
} from '@/common/constants/orders.constants';
import { MS_PER_MINUTE } from '@/common/constants/time.constants';
import type { OrderTransactionsService } from '@/modules/tracking/services/order-transactions.service';
import { queueDatabase } from '@test/support/queue-database';
import type { CourierCandidatesService } from './courier-candidates.service';
import type { DispatchOrdersService } from './dispatch-orders.service';
import type { OfferNotifierService } from './offer-notifier.service';
import type { OfferRoutesService } from './offer-routes.service';
import { OrderDispatchService } from './order-dispatch.service';
import type { OrderOffersService } from './order-offers.service';

const dialect = new PgDialect({ casing: 'snake_case' });
const NOW = new Date('2026-10-30T12:00:00Z');
const ORDER = {
  orderId: 42,
  status: 'confirmed' as const,
  pickup: { latitude: 53.9, longitude: 27.55 },
  delivery: { latitude: 53.91, longitude: 27.6 },
  parcel: { weightKg: 2.5, lengthCm: 30, widthCm: 20, heightCm: 10, isFragile: false },
  round: 3,
  paidAt: new Date(NOW.getTime() - 2 * MS_PER_MINUTE),
  confirmedAt: new Date(NOW.getTime() - 2 * MS_PER_MINUTE),
};

function setUp(
  offersCounted: number,
  paidAt: Date | null = ORDER.paidAt,
  confirmedAt: Date | null = paidAt,
  status: 'confirmed' | 'awaiting_confirmation' = 'confirmed',
) {
  const fake = queueDatabase([[{ total: offersCounted }]]);
  const findNearest = jest.fn().mockResolvedValue([]);
  const plan = jest.fn().mockResolvedValue(null);
  const createOffer = jest.fn().mockResolvedValue(99);
  const run = jest.fn();
  const service = new OrderDispatchService(
    fake.db,
    {
      load: jest.fn().mockResolvedValue({ ...ORDER, status, paidAt, confirmedAt }),
    } as unknown as DispatchOrdersService,
    { findNearest } as unknown as CourierCandidatesService,
    { plan } as unknown as OfferRoutesService,
    { create: createOffer } as unknown as OrderOffersService,
    {} as OfferNotifierService,
    { run } as unknown as OrderTransactionsService,
  );

  return { service, fake, findNearest, plan, createOffer, run };
}

describe('OrderDispatchService', () => {
  it('should count only the offers of the current round that were not revoked', async () => {
    const { service, fake } = setUp(0);

    await service.dispatch(42, NOW);

    const countWhere = fake.calls.find((call) => call.method === 'where')?.args[0] as SQL;
    const { sql, params } = dialect.sqlToQuery(countWhere);

    expect(sql).toBe(
      '("order_offers"."order_id" = $1 and "order_offers"."round" = $2 and "order_offers"."status" <> $3)',
    );
    expect(params).toEqual([42, 3, 'revoked']);
  });

  it('should keep searching while fewer than five offers count before 10 minutes', async () => {
    const { service, findNearest, run } = setUp(
      4,
      new Date(NOW.getTime() - AUTO_SEARCH_TIMEOUT_MS + 1000),
    );

    await service.dispatch(42, NOW);

    expect(findNearest).toHaveBeenCalled();
    expect(run).not.toHaveBeenCalled();
  });

  it('should hand the order to a manager after five counted offers', async () => {
    const { service, findNearest, run } = setUp(5);
    run.mockResolvedValue(undefined);

    await service.dispatch(42, NOW);

    expect(findNearest).not.toHaveBeenCalled();
    expect(run).toHaveBeenCalledTimes(1);
  });

  it('should move the order to manual assignment at 10 minutes from paidAt without searching candidates', async () => {
    const timedOut = new Date(NOW.getTime() - AUTO_SEARCH_TIMEOUT_MS);
    const { service, findNearest, run } = setUp(0, timedOut);
    run.mockResolvedValue(undefined);

    await service.dispatch(42, NOW);

    expect(findNearest).not.toHaveBeenCalled();
    expect(run).toHaveBeenCalledTimes(1);
  });

  it('should not move to manual or search once the 20-minute expiration deadline has passed', async () => {
    const expired = new Date(NOW.getTime() - MANUAL_ASSIGNMENT_DEADLINE_MS);
    const { service, findNearest, run } = setUp(0, expired);

    await service.dispatch(42, NOW);

    expect(findNearest).not.toHaveBeenCalled();
    expect(run).not.toHaveBeenCalled();
  });

  it('should move timed-out orders to manual assignment even when offers are disallowed', async () => {
    const timedOut = new Date(NOW.getTime() - AUTO_SEARCH_TIMEOUT_MS);
    const { service, findNearest, run } = setUp(0, timedOut);
    run.mockResolvedValue(undefined);

    await service.dispatch(42, NOW, false);

    expect(findNearest).not.toHaveBeenCalled();
    expect(run).toHaveBeenCalledTimes(1);
  });

  it('should not create an offer when OSRM route planning crosses the 10-minute deadline', async () => {
    jest.useFakeTimers().setSystemTime(NOW);
    try {
      const almostTimedOut = new Date(NOW.getTime() - AUTO_SEARCH_TIMEOUT_MS + 1000);
      const { service, findNearest, plan, createOffer, run } = setUp(0, almostTimedOut);
      findNearest.mockResolvedValue([{ courierId: 7, distanceMeters: 300 }]);
      plan.mockImplementation(async () => {
        jest.advanceTimersByTime(2000);
        return { courierId: 7, etaMinutes: 5 };
      });
      run.mockResolvedValue(undefined);

      await service.dispatch(42);

      expect(plan).toHaveBeenCalledTimes(1);
      expect(createOffer).not.toHaveBeenCalled();
      expect(run).toHaveBeenCalledTimes(1);
    } finally {
      jest.useRealTimers();
    }
  });

  it('should not dispatch or escalate unmoderated orders', async () => {
    const { service, findNearest, run } = setUp(0, ORDER.paidAt, null, 'awaiting_confirmation');

    await service.dispatch(42, NOW);

    expect(findNearest).not.toHaveBeenCalled();
    expect(run).not.toHaveBeenCalled();
  });
});
