import { Logger } from '@nestjs/common';
import type { Database, Transaction } from '@/database/database.module';
import { queueDatabase } from '@test/support/queue-database';
import {
  COURIER_AUTO_OFFLINE_BATCH_SIZE,
  COURIER_AUTO_OFFLINE_TIMEOUT_MS,
} from '../constants/couriers.constants';
import { CourierAutoOfflineService } from './courier-auto-offline.service';
import type { CourierAvailabilityService } from './courier-availability.service';
import type { CourierProfilesService } from './courier-profiles.service';
import { CourierShiftEventsService } from './courier-shift-events.service';

const NOW = new Date('2026-12-06T12:10:00.000Z');
const STALE = new Date(NOW.getTime() - COURIER_AUTO_OFFLINE_TIMEOUT_MS);
const FRESH = new Date(STALE.getTime() + 1_000);
const row = (locationUpdatedAt: Date | null, availableSince: Date | null, updatedAt: Date) => ({
  isAvailable: true,
  locationUpdatedAt,
  availableSince,
  updatedAt,
});

type SavepointPlan = {
  row?: ReturnType<typeof row> | null;
  activeOrderId?: number | null;
  throwError?: boolean;
};

function createHarness(lockAcquired: boolean, batches: number[][], plans: SavepointPlan[] = []) {
  const log: string[] = [];
  const takeOffShift = jest.fn(async (_tx: Transaction, courierProfileId: number) => {
    log.push(`takeOffShift:${courierProfileId}`);
  });
  const findActiveOrderId = jest.fn();
  const shiftEvents = new CourierShiftEventsService();
  shiftEvents.subscribe((event) =>
    log.push(`publish:${event.courierProfileId}:${event.isAvailable}:${event.autoOfflineAt ?? ''}`),
  );
  let batchIndex = 0;
  let planIndex = 0;
  const outerTx = {
    execute: jest.fn().mockResolvedValue({ rows: [{ locked: lockAcquired }] }),
    select: jest.fn(() => {
      const chain = {
        from: (table: unknown) => {
          const isOuter =
            typeof table === 'object' && table !== null && 'courierProfileId' in table;
          const rows = isOuter
            ? (batches[batchIndex++] ?? []).map((id) => ({ courierProfileId: id }))
            : [];
          return queueDatabase([rows]).db;
        },
      };
      return chain;
    }),
    transaction: jest.fn(async (work: (tx: Transaction) => Promise<unknown>) => {
      const plan = plans[planIndex] ?? {};
      planIndex += 1;
      if (plan.throwError) {
        throw new Error('unexpected row error');
      }
      findActiveOrderId.mockResolvedValueOnce(plan.activeOrderId ?? null);
      return work(queueDatabase([plan.row ? [plan.row] : []]).tx);
    }),
  };
  const db = {
    transaction: async (work: (tx: Transaction) => Promise<void>) => {
      await work(outerTx as unknown as Transaction);
      log.push('commit');
    },
  } as unknown as Database;
  const service = new CourierAutoOfflineService(
    db,
    { findActiveOrderId } as unknown as CourierProfilesService,
    { takeOffShift } as unknown as CourierAvailabilityService,
    shiftEvents,
  );
  return { service, log, takeOffShift, outerTx, getBatchCalls: () => batchIndex };
}

describe('CourierAutoOfflineService', () => {
  const logError = jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
  beforeEach(() => logError.mockClear());
  afterAll(() => logError.mockRestore());

  it('should transition eligible inactive couriers offline and publish events after commit', async () => {
    const h = createHarness(
      true,
      [[11, 12]],
      [
        { row: row(STALE, STALE, STALE), activeOrderId: null },
        { row: row(null, STALE, FRESH), activeOrderId: null },
      ],
    );
    const result = await h.service.reconcile(NOW);

    expect(result).toEqual({ transitionedCount: 2, courierProfileIds: [11, 12] });
    expect(h.takeOffShift.mock.calls.map((args) => args.slice(1))).toEqual([
      [11, { autoOfflineAt: NOW }],
      [12, { autoOfflineAt: NOW }],
    ]);
    expect(h.log).toEqual([
      'takeOffShift:11',
      'takeOffShift:12',
      'commit',
      `publish:11:false:${NOW.toISOString()}`,
      `publish:12:false:${NOW.toISOString()}`,
    ]);
  });

  it('should skip reconciliation immediately when another worker holds the advisory lock', async () => {
    const h = createHarness(false, [[11]]);
    const result = await h.service.reconcile(NOW);

    expect(result).toEqual({ transitionedCount: 0, courierProfileIds: [] });
    expect(h.outerTx.select).not.toHaveBeenCalled();
    expect(h.takeOffShift).not.toHaveBeenCalled();
  });

  it('should skip couriers whose position became fresh or who received an active order', async () => {
    const h = createHarness(
      true,
      [[11, 12, 13]],
      [
        { row: row(FRESH, STALE, STALE) },
        { row: row(STALE, STALE, STALE), activeOrderId: 99 },
        { row: null },
      ],
    );
    const result = await h.service.reconcile(NOW);

    expect(result).toEqual({ transitionedCount: 0, courierProfileIds: [] });
    expect(h.takeOffShift).not.toHaveBeenCalled();
  });

  it('should isolate unexpected per-courier savepoint errors and advance past full skipped batch', async () => {
    const full = Array.from({ length: COURIER_AUTO_OFFLINE_BATCH_SIZE }, (_, i) => i + 1);
    const tail = COURIER_AUTO_OFFLINE_BATCH_SIZE + 5;
    const plans: SavepointPlan[] = full.map((_, i) =>
      i === 0 ? { throwError: true } : { row: null },
    );
    plans.push({ row: row(STALE, STALE, STALE), activeOrderId: null });

    const h = createHarness(true, [full, [tail]], plans);
    const result = await h.service.reconcile(NOW);

    expect(h.getBatchCalls()).toBe(2);
    expect(logError).toHaveBeenCalledTimes(1);
    expect(result.courierProfileIds).toEqual([tail]);
  });
});
