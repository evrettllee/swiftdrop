import type { CourierMapItem } from '@/shared/staff-api';
import { type LiveCourier, liveState, seenAtOf } from './courier-state';

export type PositionUpdate = {
  lat: number;
  lng: number;
  serverAtMs: number;
  seenAt: number;
};

export function toLiveCouriers(
  items: readonly CourierMapItem[],
  receivedAt: number,
  updates: ReadonlyMap<number, PositionUpdate>,
  now: number,
): LiveCourier[] {
  return items.map((item) => {
    const loadedSeenAt = seenAtOf(item, receivedAt);
    const loadedServerAtMs = item.positionAt?.getTime() ?? null;
    const update = updates.get(item.courierId);
    const isUpdated =
      update !== undefined && (loadedServerAtMs === null || update.serverAtMs > loadedServerAtMs);
    const position = isUpdated
      ? { lat: update.lat, lng: update.lng, seenAt: update.seenAt }
      : { lat: item.lat, lng: item.lng, seenAt: loadedSeenAt };
    const courier = {
      courierId: item.courierId,
      name: item.name,
      avatarUrl: item.avatarUrl,
      phone: item.phone,
      vehicleType: item.vehicleType,
      ...position,
      activeOrder: item.activeOrder,
      openOfferOrderId: item.openOfferOrderId,
      ratingAverage: item.ratingAverage,
      ratingCount: item.ratingCount,
    };

    return { ...courier, state: liveState(courier, now) };
  });
}
