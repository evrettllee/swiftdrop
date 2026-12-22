import { useCallback, useEffect, useMemo } from 'react';
import { LIST_COLLECTION } from '@/shared/config';
import { useCollectionListParams, usePageBoundsClamp } from '@/shared/lib/list-params';
import {
  SOCKET_EVENTS,
  type TypedSocketEvent,
  useSocketEventBatch,
  useSocketReconnect,
} from '@/shared/realtime';
import { type CouriersMapQuery, isSearchUsable } from '@/shared/staff-api';
import { MAP_PARAMS_CONFIG } from '../config/map-params';
import { compareCouriers, type LiveCourier, pointOf, statesOf } from '../lib/courier-state';
import { useCouriersList } from './useCouriersList';
import { useCouriersMap } from './useCouriersMap';
import { useLiveCouriers } from './useLiveCouriers';
import { useSelectedCourier } from './useSelectedCourier';

const LIVE_EVENTS: readonly TypedSocketEvent[] = [
  SOCKET_EVENTS.STAFF_COURIER,
  SOCKET_EVENTS.STAFF_ORDER,
];

function buildMapQuery(
  state: ReturnType<
    typeof useCollectionListParams<typeof MAP_PARAMS_CONFIG.defaults>
  >['values']['state'],
  vehicleType: ReturnType<
    typeof useCollectionListParams<typeof MAP_PARAMS_CONFIG.defaults>
  >['values']['vehicleType'],
  q: string | null,
): CouriersMapQuery {
  return {
    states: statesOf(state),
    vehicleTypes: vehicleType.length === 0 ? null : vehicleType,
    search: q !== null && isSearchUsable(q) ? q : null,
  };
}

function useSelectionAndBounds(
  params: ReturnType<typeof useCollectionListParams<typeof MAP_PARAMS_CONFIG.defaults>>,
  map: ReturnType<typeof useCouriersMap>,
  list: ReturnType<typeof useCouriersList>,
  shown: readonly LiveCourier[],
  listShown: readonly LiveCourier[],
) {
  const listTotal = list.answer?.data?.total ?? 0;

  usePageBoundsClamp(
    !list.isLoading && list.answer?.isFailed === false && list.answer.data !== null,
    params.values.page,
    listTotal,
    params.values.limit,
    params.replacePage,
  );

  const { selectedId, select } = useSelectedCourier();
  const selected =
    shown.find(({ courierId }) => courierId === selectedId) ??
    listShown.find(({ courierId }) => courierId === selectedId) ??
    null;
  const isSettled =
    (!map.isLoading && map.answer?.isFailed === false && map.answer.data !== null) ||
    (!list.isLoading && list.answer?.isFailed === false && list.answer.data !== null);

  useEffect(() => {
    if (isSettled && selectedId !== null && selected === null) {
      select(null);
    }
  }, [isSettled, selectedId, selected, select]);

  return { listTotal, selectedId, selected, select };
}

export function useManagerMap() {
  const params = useCollectionListParams(MAP_PARAMS_CONFIG, LIST_COLLECTION.MANAGER_COURIERS);
  const { state, vehicleType, q, sort, page, limit } = params.values;
  const query = useMemo<CouriersMapQuery>(
    () => buildMapQuery(state, vehicleType, q),
    [state, vehicleType, q],
  );
  const listInput = useMemo(() => ({ ...query, sort, page, limit }), [query, sort, page, limit]);
  const map = useCouriersMap(query);
  const list = useCouriersList(listInput);
  const reloadAll = useCallback(() => {
    map.reload();
    list.reload();
  }, [map, list]);

  useSocketEventBatch(LIVE_EVENTS, reloadAll);
  useSocketReconnect(reloadAll);
  const live = useLiveCouriers(map.answer, list.answer, state);
  const shown = useMemo(() => [...live.shown].sort(compareCouriers), [live.shown]);
  const { selectedId, selected, select } = useSelectionAndBounds(
    params,
    map,
    list,
    shown,
    live.listShown,
  );

  return {
    ...live,
    shown,
    listTotal: list.answer?.data?.total ?? 0,
    params,
    query,
    committedCount: live.chips?.find((chip) => chip.filter === state)?.count ?? null,
    isLoading: map.isLoading,
    isFailed: map.answer?.isFailed === true,
    hasData: (map.answer?.data ?? null) !== null,
    reloadMap: map.reload,
    isListLoading: list.isLoading,
    isListFailed: list.answer?.isFailed === true,
    hasListData: (list.answer?.data ?? null) !== null,
    reloadList: list.reload,
    selected,
    selectedPoint: pointOf(selected),
    selectedId,
    select,
  };
}
