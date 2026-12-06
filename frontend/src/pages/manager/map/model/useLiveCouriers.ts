import { useMemo } from 'react';
import { useNow } from '@/shared/lib/clock';
import type { GeoPoint } from '@/shared/lib/geo';
import { NO_SIGNAL_TICK_MS, type MapFilter } from '../config/map';
import { filterChips, isInFilter, liveCounts } from '../lib/courier-state';
import { toLiveCouriers } from '../lib/live-couriers';
import type { ListAnswer } from './useCouriersList';
import type { MapAnswer } from './useCouriersMap';
import { useLivePositions } from './useLivePositions';

export function useLiveCouriers(
  mapAnswer: MapAnswer | null,
  listAnswer: ListAnswer | null,
  filter: MapFilter | null,
) {
  const mapData = mapAnswer?.data ?? null;
  const listData = listAnswer?.data ?? null;
  const mapReceivedAt = mapAnswer?.receivedAt ?? 0;
  const listReceivedAt = listAnswer?.receivedAt ?? 0;
  const now = Math.max(useNow(NO_SIGNAL_TICK_MS), mapReceivedAt, listReceivedAt);

  const loadedIds = useMemo(() => {
    const ids = new Set<number>();

    for (const item of mapData?.items ?? []) {
      ids.add(item.courierId);
    }

    for (const item of listData?.items ?? []) {
      ids.add(item.courierId);
    }

    return ids;
  }, [mapData, listData]);

  const updates = useLivePositions(loadedIds);
  const mapCouriers = useMemo(
    () => (mapData === null ? [] : toLiveCouriers(mapData.items, mapReceivedAt, updates, now)),
    [mapData, mapReceivedAt, updates, now],
  );
  const shown = useMemo(
    () => mapCouriers.filter((courier) => isInFilter(courier.state, filter)),
    [mapCouriers, filter],
  );
  const listShown = useMemo(
    () => (listData === null ? [] : toLiveCouriers(listData.items, listReceivedAt, updates, now)),
    [listData, listReceivedAt, updates, now],
  );
  const fitPoints = useMemo(
    () =>
      shown.flatMap(({ lat, lng }): GeoPoint[] =>
        lat === null || lng === null ? [] : [{ latitude: lat, longitude: lng }],
      ),
    [shown],
  );

  return {
    now,
    shown,
    listShown,
    fitPoints,
    chips:
      mapData === null ? null : filterChips(liveCounts(mapData.counts, mapData.items, mapCouriers)),
  };
}
