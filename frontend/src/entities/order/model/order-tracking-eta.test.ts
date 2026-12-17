import { expect, test } from '@playwright/test';
import { type ClientOrderRoute, ORDER_STATUS, ROUTE_SEGMENT_KIND } from '@/shared/api';
import { FakeClock } from '@/shared/lib/clock';
import { COURIER_LEG_TARGET } from '@/shared/realtime';
import { OrderTracking } from './order-tracking';

const START_MS = Date.parse('2026-10-24T12:00:00Z');
const LEG = { geometry: 'leg', toPoint: COURIER_LEG_TARGET.PICKUP };

function at(offsetMs: number): Date {
  return new Date(START_MS + offsetMs);
}

function assigned(): OrderTracking {
  const tracking = new OrderTracking(new FakeClock(START_MS));
  tracking.applyStatus(ORDER_STATUS.COURIER_ASSIGNED, at(30 * 60_000));

  return tracking;
}

function pickupRoute(geometry: string, pickupEtaAt: Date | null): ClientOrderRoute {
  return {
    segments: [{ kind: ROUTE_SEGMENT_KIND.TO_PICKUP, geometry }],
    courierPosition: null,
    pickupEtaAt,
  };
}

test('should keep newer socket eta when an older route response arrives later', () => {
  const tracking = assigned();
  const initialVersion = tracking.getEtaVersion();
  const socketEta = at(7 * 60_000);

  tracking.applyEta(at(30 * 60_000), LEG, socketEta);
  tracking.applyRoute(pickupRoute('rest-leg', null), initialVersion);

  expect(tracking.getState().pickupEtaAt).toEqual(socketEta);
  expect(tracking.getState().courierLeg).toEqual(LEG);
});

test('should ignore stale route eta after courier change and apply fresh route eta', () => {
  const tracking = assigned();
  tracking.applyEta(at(30 * 60_000), LEG, at(7 * 60_000));
  const beforeChangeVersion = tracking.getEtaVersion();

  tracking.applyCourierChange();
  tracking.applyRoute(pickupRoute('old-courier-leg', at(4 * 60_000)), beforeChangeVersion);

  expect(tracking.getState().pickupEtaAt).toBeNull();
  expect(tracking.getState().courierLeg).toBeNull();

  const refreshedVersion = tracking.getEtaVersion();
  const nextEta = at(9 * 60_000);
  tracking.applyRoute(pickupRoute('new-courier-leg', nextEta), refreshedVersion);

  expect(tracking.getState().pickupEtaAt).toEqual(nextEta);
  expect(tracking.getState().courierLeg).toEqual({
    geometry: 'new-courier-leg',
    toPoint: COURIER_LEG_TARGET.PICKUP,
  });
});

test('should ignore stale pre-pickup route eta after status transitions to picked_up', () => {
  const tracking = assigned();
  tracking.applyEta(at(30 * 60_000), LEG, at(7 * 60_000));
  const prePickupVersion = tracking.getEtaVersion();

  tracking.applyStatus(ORDER_STATUS.PICKED_UP, at(25 * 60_000));
  tracking.applyRoute(pickupRoute('rest-leg', null), prePickupVersion);

  expect(tracking.getState().pickupEtaAt).toBeNull();
  expect(tracking.getState().courierLeg).toBeNull();
});
