import { Logger } from '@nestjs/common';
import type { SQL } from 'drizzle-orm';
import type { Database, Transaction } from '@/database/database.module';
import { queueDatabase } from '@test/support/queue-database';
import {
  COURIER_AUTO_OFFLINE_BATCH_SIZE,
  COURIER_AUTO_OFFLINE_MAX_BATCHES_PER_RUN,
  COURIER_AUTO_OFFLINE_TIMEOUT_MS,
} from '../constants/couriers.constants';
import { CourierAutoOfflineService } from './courier-auto-offline.service';
import type { CourierAvailabilityService } from './courier-availability.service';
import type { CourierProfilesService } from './courier-profiles.service';
import { CourierShiftEventsService } from './courier-shift-events.service';

const NOW = new Date('2026-12-06T12:10:00.000Z');
const STALE = new Date(NOW.getTime() - COURIER_AUTO_OFFLINE_TIMEOUT_MS);
const TOTAL_CAPPED = COURIER_AUTO_OFFLINE_MAX_BATCHES_PER_RUN * COURIER_AUTO_OFFLINE_BATCH_SIZE;
const TAIL_ID = TOTAL_CAPPED + 42;

function extractAfterCourierId(predicate: SQL): number {
  const outerChunks = (predicate as unknown as { queryChunks?: unknown[] }).queryChunks ?? [];

  for (const chunk of outerChunks) {
    if (typeof chunk === 'object' && chunk !== null && 'queryChunks' in chunk) {
      const inner = (chunk as { queryChunks?: unknown[] }).queryChunks ?? [];
      for (const item of inner) {
        if (typeof item === 'object' && item !== null && 'queryChunks' in item) {
          const leaf = (item as { queryChunks?: unknown[] }).queryChunks ?? [];
          const hasGt = leaf.some(
            (part) =>
              typeof part === 'object' &&
              part !== null &&
              'value' in part &&
              Array.isArray((part as { value: unknown }).value) &&
              (part as { value: string[] }).value.some((v) => v.includes('>')),
          );
          const param = leaf.find(
            (part) =>
              typeof part === 'object' &&
              part !== null &&
              'value' in part &&
              typeof (part as { value: unknown }).value === 'number',
          );
          if (hasGt && param) {
            return (param as { value: number }).value;
          }
        }
      }
    }
  }

  return -1;
}

function createCursorService(seenCursors: number[]) {
  const takeOffShift = jest.fn(async () => undefined);
  const findActiveOrderId = jest.fn(async () => null);
  let remainingFailures = TOTAL_CAPPED;

  const outerTx = {
    execute: jest.fn().mockResolvedValue({ rows: [{ locked: true }] }),
    select: jest.fn(() => ({
      from: (table: unknown) => {
        if (typeof table !== 'object' || table === null || !('courierProfileId' in table)) {
          return queueDatabase([[]]).db;
        }
        return {
          where: (predicate: SQL) => {
            const afterId = extractAfterCourierId(predicate);
            seenCursors.push(afterId);
            const batch =
              afterId < TOTAL_CAPPED
                ? Array.from({ length: COURIER_AUTO_OFFLINE_BATCH_SIZE }, (_, i) => ({
                    courierProfileId: afterId + i + 1,
                  }))
                : afterId === TOTAL_CAPPED
                  ? [{ courierProfileId: TAIL_ID }]
                  : [];
            return queueDatabase([batch]).db;
          },
        };
      },
    })),
    transaction: jest.fn(async (work: (tx: Transaction) => Promise<unknown>) => {
      if (remainingFailures > 0) {
        remainingFailures -= 1;
        throw new Error('transient candidate failure');
      }
      return work(
        queueDatabase([
          [
            {
              isAvailable: true,
              locationUpdatedAt: STALE,
              availableSince: STALE,
              updatedAt: STALE,
            },
          ],
        ]).tx,
      );
    }),
  };

  const db = {
    transaction: async (work: (tx: Transaction) => Promise<void>) =>
      work(outerTx as unknown as Transaction),
  } as unknown as Database;

  return new CourierAutoOfflineService(
    db,
    { findActiveOrderId } as unknown as CourierProfilesService,
    { takeOffShift } as unknown as CourierAvailabilityService,
    new CourierShiftEventsService(),
  );
}

describe('CourierAutoOfflineService cross-run cursor fairness', () => {
  const logError = jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
  afterAll(() => logError.mockRestore());

  it('should advance across runs beyond max batches per run and wrap back to zero after tail', async () => {
    const seenCursors: number[] = [];
    const service = createCursorService(seenCursors);

    const first = await service.reconcile(NOW);
    const second = await service.reconcile(NOW);
    const third = await service.reconcile(NOW);

    expect(first).toEqual({ transitionedCount: 0, courierProfileIds: [] });
    expect(second).toEqual({ transitionedCount: 1, courierProfileIds: [TAIL_ID] });
    expect(third.transitionedCount).toBe(TOTAL_CAPPED);
    expect(seenCursors[0]).toBe(0);
    expect(seenCursors[COURIER_AUTO_OFFLINE_MAX_BATCHES_PER_RUN]).toBe(TOTAL_CAPPED);
    expect(seenCursors[COURIER_AUTO_OFFLINE_MAX_BATCHES_PER_RUN + 1]).toBe(0);
  });
});
