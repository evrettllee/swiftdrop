import { COURIER_AUTO_OFFLINE_TIMEOUT_MS } from '../constants/couriers.constants';
import { isCourierAutoOfflineEligible, resolveCourierActivityAt } from './auto-offline';

const NOW = new Date('2026-12-06T12:10:00.000Z');
const CUTOFF = new Date(NOW.getTime() - COURIER_AUTO_OFFLINE_TIMEOUT_MS);
const FRESH = new Date(CUTOFF.getTime() + 1);
const STALE = new Date(CUTOFF.getTime());
const UPDATED_AT = new Date('2026-12-06T11:50:00.000Z');

describe('isCourierAutoOfflineEligible', () => {
  it('should keep an available courier online while initial grace period has not expired', () => {
    expect(
      isCourierAutoOfflineEligible(
        {
          isAvailable: true,
          locationUpdatedAt: null,
          availableSince: FRESH,
          updatedAt: UPDATED_AT,
        },
        CUTOFF,
        null,
      ),
    ).toBe(false);
  });

  it('should mark courier eligible at exact 5 minute grace expiry without location updates', () => {
    expect(
      isCourierAutoOfflineEligible(
        {
          isAvailable: true,
          locationUpdatedAt: null,
          availableSince: STALE,
          updatedAt: FRESH,
        },
        CUTOFF,
        null,
      ),
    ).toBe(true);
  });

  it('should prefer locationUpdatedAt over availableSince when evaluating freshness', () => {
    expect(
      isCourierAutoOfflineEligible(
        {
          isAvailable: true,
          locationUpdatedAt: FRESH,
          availableSince: STALE,
          updatedAt: STALE,
        },
        CUTOFF,
        null,
      ),
    ).toBe(false);
  });

  it('should preserve active deliveries regardless of stale location age', () => {
    expect(
      isCourierAutoOfflineEligible(
        {
          isAvailable: true,
          locationUpdatedAt: STALE,
          availableSince: STALE,
          updatedAt: STALE,
        },
        CUTOFF,
        42,
      ),
    ).toBe(false);
  });

  it('should skip couriers who are already unavailable', () => {
    expect(
      isCourierAutoOfflineEligible(
        {
          isAvailable: false,
          locationUpdatedAt: STALE,
          availableSince: STALE,
          updatedAt: STALE,
        },
        CUTOFF,
        null,
      ),
    ).toBe(false);
  });

  it('should prefer newer availableSince over stale previous-shift locationUpdatedAt', () => {
    expect(
      resolveCourierActivityAt({
        isAvailable: true,
        locationUpdatedAt: new Date(STALE.getTime() - 60_000),
        availableSince: FRESH,
        updatedAt: FRESH,
      }),
    ).toEqual(FRESH);

    expect(
      isCourierAutoOfflineEligible(
        {
          isAvailable: true,
          locationUpdatedAt: new Date(STALE.getTime() - 60_000),
          availableSince: FRESH,
          updatedAt: FRESH,
        },
        CUTOFF,
        null,
      ),
    ).toBe(false);
  });

  it('should ignore newer updatedAt when shift location or availability timestamps exist', () => {
    expect(
      isCourierAutoOfflineEligible(
        {
          isAvailable: true,
          locationUpdatedAt: STALE,
          availableSince: STALE,
          updatedAt: FRESH,
        },
        CUTOFF,
        null,
      ),
    ).toBe(true);
  });

  it('should fall back to updatedAt when both locationUpdatedAt and availableSince are null', () => {
    const state = {
      isAvailable: true,
      locationUpdatedAt: null,
      availableSince: null,
      updatedAt: STALE,
    };

    expect(resolveCourierActivityAt(state)).toEqual(STALE);
    expect(isCourierAutoOfflineEligible(state, CUTOFF, null)).toBe(true);
  });
});
