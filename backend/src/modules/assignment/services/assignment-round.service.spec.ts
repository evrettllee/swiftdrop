import { AUTO_SEARCH_TIMEOUT_MS } from '@/common/constants/orders.constants';
import { MS_PER_MINUTE } from '@/common/constants/time.constants';
import type { OsrmService } from '@/integrations/osrm/services/osrm.service';
import type { OrderTransactionsService } from '@/modules/tracking/services/order-transactions.service';
import { queueDatabase } from '@test/support/queue-database';
import { AssignmentJob } from '../jobs/assignment.job';
import { AssignmentRoundService } from './assignment-round.service';
import type { CourierCandidatesService } from './courier-candidates.service';
import type { DispatchOrdersService } from './dispatch-orders.service';
import type { OfferNotifierService } from './offer-notifier.service';
import type { OfferRoutesService } from './offer-routes.service';
import { OrderDispatchService } from './order-dispatch.service';
import type { OrderOffersService } from './order-offers.service';
import type { StaleOffersService } from './stale-offers.service';

const NOW = new Date('2026-10-30T12:00:00Z');
const ORDER = {
  orderId: 42,
  pickup: { latitude: 53.9, longitude: 27.55 },
  delivery: { latitude: 53.91, longitude: 27.6 },
  parcel: { weightKg: 2.5, lengthCm: 30, widthCm: 20, heightCm: 10, isFragile: false },
  round: 1,
};

describe('AssignmentRoundService scheduled clock propagation', () => {
  it('should evaluate fresh post-OSRM time and avoid opening offers past 10m from AssignmentJob.runScheduled', async () => {
    jest.useFakeTimers().setSystemTime(NOW);
    try {
      const almostTimedOut = new Date(NOW.getTime() - AUTO_SEARCH_TIMEOUT_MS + 1000);
      const roundsDb = queueDatabase([[{ orderId: 42 }]]);
      const dispatchDb = queueDatabase([[{ total: 0 }]]);
      const findNearest = jest.fn().mockResolvedValue([{ courierId: 7, distanceMeters: 250 }]);
      const plan = jest.fn().mockImplementation(async () => {
        jest.advanceTimersByTime(2000);
        return { courierId: 7, etaMinutes: 5 };
      });
      const createOffer = jest.fn().mockResolvedValue(99);
      const runTx = jest.fn().mockResolvedValue(undefined);
      const dispatcher = new OrderDispatchService(
        dispatchDb.db,
        {
          load: jest.fn().mockResolvedValue({
            ...ORDER,
            status: 'confirmed',
            paidAt: almostTimedOut,
            confirmedAt: almostTimedOut,
          }),
        } as unknown as DispatchOrdersService,
        { findNearest } as unknown as CourierCandidatesService,
        { plan } as unknown as OfferRoutesService,
        { create: createOffer } as unknown as OrderOffersService,
        {} as OfferNotifierService,
        { run: runTx } as unknown as OrderTransactionsService,
      );
      const closeStale = jest.fn().mockResolvedValue(0);
      const rounds = new AssignmentRoundService(
        roundsDb.db,
        { close: closeStale } as unknown as StaleOffersService,
        dispatcher,
        { isAvailable: () => true } as unknown as OsrmService,
      );
      const job = new AssignmentJob(rounds);

      await job.runScheduled();

      expect(closeStale).toHaveBeenCalledWith(undefined);
      expect(plan).toHaveBeenCalledTimes(1);
      expect(createOffer).not.toHaveBeenCalled();
      expect(runTx).toHaveBeenCalledTimes(1);
    } finally {
      jest.useRealTimers();
    }
  });

  it('should forward explicit deterministic now when passed to AssignmentRoundService.run', async () => {
    const fixedNow = new Date(NOW.getTime() - 5 * MS_PER_MINUTE);
    const roundsDb = queueDatabase([[{ orderId: 42 }]]);
    const closeStale = jest.fn().mockResolvedValue(0);
    const dispatch = jest.fn().mockResolvedValue(undefined);
    const rounds = new AssignmentRoundService(
      roundsDb.db,
      { close: closeStale } as unknown as StaleOffersService,
      { dispatch } as unknown as OrderDispatchService,
      { isAvailable: () => true } as unknown as OsrmService,
    );

    await rounds.run(fixedNow);

    expect(closeStale).toHaveBeenCalledWith(fixedNow);
    expect(dispatch).toHaveBeenCalledWith(42, fixedNow, true);
  });
});
