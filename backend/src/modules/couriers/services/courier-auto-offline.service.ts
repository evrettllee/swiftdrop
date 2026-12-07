import { Inject, Injectable, Logger } from '@nestjs/common';
import { eq, sql } from 'drizzle-orm';
import { ROW_LOCK_NO_KEY_UPDATE, SINGLE_ROW_LIMIT } from '@/common/constants/database.constants';
import { describeError } from '@/common/utils/describe-error';
import { DRIZZLE } from '@/database/database.constants';
import type { Database, Transaction } from '@/database/database.module';
import { courierProfiles } from '@/database/schema';
import {
  COURIER_AUTO_OFFLINE_BATCH_SIZE,
  COURIER_AUTO_OFFLINE_LOCK_KEY,
  COURIER_AUTO_OFFLINE_MAX_BATCHES_PER_RUN,
  COURIER_AUTO_OFFLINE_TIMEOUT_MS,
} from '../constants/couriers.constants';
import type { CourierAutoOfflineResult, CourierShiftEvent } from '../types/couriers.types';
import {
  findAutoOfflineCandidateIds,
  isCourierAutoOfflineEligible,
} from '../utils/auto-offline';
import { CourierAvailabilityService } from './courier-availability.service';
import { CourierProfilesService } from './courier-profiles.service';
import { CourierShiftEventsService } from './courier-shift-events.service';

@Injectable()
export class CourierAutoOfflineService {
  private readonly logger = new Logger(CourierAutoOfflineService.name);
  private nextAfterCourierId = 0;

  constructor(
    @Inject(DRIZZLE) private readonly db: Database,
    private readonly profiles: CourierProfilesService,
    private readonly availability: CourierAvailabilityService,
    private readonly shiftEvents: CourierShiftEventsService,
  ) {}

  async reconcile(now: Date = new Date()): Promise<CourierAutoOfflineResult> {
    const cutoff = new Date(now.getTime() - COURIER_AUTO_OFFLINE_TIMEOUT_MS);
    const events: CourierShiftEvent[] = [];
    let lockAcquired = false;
    let nextCursor = this.nextAfterCourierId;

    await this.db.transaction(async (tx) => {
      if (!(await this.tryAcquireLock(tx))) {
        return;
      }

      lockAcquired = true;
      let afterCourierId = this.nextAfterCourierId;

      for (let batch = 0; batch < COURIER_AUTO_OFFLINE_MAX_BATCHES_PER_RUN; batch += 1) {
        const candidates = await findAutoOfflineCandidateIds(tx, cutoff, afterCourierId);

        for (const courierProfileId of candidates) {
          const transitioned = await this.reconcileCandidate(tx, courierProfileId, now, cutoff);

          if (transitioned !== null) {
            events.push(transitioned);
          }
        }

        if (candidates.length < COURIER_AUTO_OFFLINE_BATCH_SIZE) {
          nextCursor = 0;
          break;
        }

        afterCourierId = candidates[candidates.length - 1];
        nextCursor = afterCourierId;
      }
    });

    if (lockAcquired) {
      this.nextAfterCourierId = nextCursor;
    }

    for (const event of events) {
      this.shiftEvents.publish(event);
    }

    if (events.length > 0) {
      this.logger.log(`Took ${events.length} inactive courier(s) offline automatically`);
    }

    return {
      transitionedCount: events.length,
      courierProfileIds: events.map((event) => event.courierProfileId),
    };
  }

  private async tryAcquireLock(tx: Transaction): Promise<boolean> {
    const result = await tx.execute<{ locked: boolean }>(
      sql`SELECT pg_try_advisory_xact_lock(${COURIER_AUTO_OFFLINE_LOCK_KEY}) AS locked`,
    );

    return result.rows[0]?.locked === true;
  }

  private async reconcileCandidate(
    tx: Transaction,
    courierProfileId: number,
    now: Date,
    cutoff: Date,
  ): Promise<CourierShiftEvent | null> {
    try {
      return await tx.transaction((savepointTx) =>
        this.transitionIfEligible(savepointTx, courierProfileId, now, cutoff),
      );
    } catch (error) {
      this.logger.error(
        `Auto-offline reconciliation for courier ${courierProfileId} failed: ${describeError(error)}`,
      );

      return null;
    }
  }

  private async transitionIfEligible(
    tx: Transaction,
    courierProfileId: number,
    now: Date,
    cutoff: Date,
  ): Promise<CourierShiftEvent | null> {
    const [locked] = await tx
      .select({
        isAvailable: courierProfiles.isAvailable,
        locationUpdatedAt: courierProfiles.locationUpdatedAt,
        availableSince: courierProfiles.availableSince,
        updatedAt: courierProfiles.updatedAt,
      })
      .from(courierProfiles)
      .where(eq(courierProfiles.courierProfileId, courierProfileId))
      .limit(SINGLE_ROW_LIMIT)
      .for(ROW_LOCK_NO_KEY_UPDATE, { skipLocked: true });

    if (!locked) {
      return null;
    }

    const activeOrderId = await this.profiles.findActiveOrderId(courierProfileId, tx);

    if (!isCourierAutoOfflineEligible(locked, cutoff, activeOrderId)) {
      return null;
    }

    await this.availability.takeOffShift(tx, courierProfileId, { autoOfflineAt: now });

    return {
      courierProfileId,
      isAvailable: false,
      autoOfflineAt: now.toISOString(),
    };
  }
}
