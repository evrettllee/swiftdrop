import { useCallback, useMemo } from 'react';
import { LIST_COLLECTION, LIST_STATUS } from '@/shared/config';
import {
  listParamsKey,
  useCollectionListParams,
  usePageBoundsClamp,
} from '@/shared/lib/list-params';
import { orderCountsStore } from '@/shared/staff-api';
import { ORDERS_PARAMS_CONFIG } from '../config/list-params';
import { toOrdersView } from './orders-view';
import { useCourierName } from './useCourierName';
import { useLiveOrders } from './useLiveOrders';
import { useOrdersLists } from './useOrdersLists';
import { useTabCounts } from './useTabCounts';

function useManagerLiveRefresh(
  view: ReturnType<typeof toOrdersView>,
  isDesktop: boolean,
  isFirstPage: boolean,
  page: number,
  listKey: string,
  reloadList: () => void,
  reloadCounts: () => void,
  resetUntil: () => void,
  update: (patch: { page: number }) => void,
) {
  const isUnfiltered = !view.hasFilters && view.filter.search === null;
  const live = useLiveOrders({
    tab: view.tab,
    listKey,
    isAuto: isUnfiltered && isFirstPage,
    onListChange: reloadList,
    onCountsChange: reloadCounts,
  });
  const { clearNew } = live;
  const showNew = useCallback(() => {
    clearNew();
    if (isDesktop && page !== 1) {
      resetUntil();
      update({ page: 1 });
      return;
    }
    reloadList();
  }, [clearNew, isDesktop, page, resetUntil, update, reloadList]);

  return { isUnfiltered, newCount: live.newCount, showNew };
}

export function useManagerOrders(isDesktop: boolean) {
  const params = useCollectionListParams(ORDERS_PARAMS_CONFIG, LIST_COLLECTION.MANAGER_ORDERS);
  const { values, update, resetUntil, setLimit, replacePage } = params;
  const view = useMemo(() => toOrdersView(values), [values]);
  const lists = useOrdersLists(params, view, isDesktop);
  usePageBoundsClamp(
    isDesktop && lists.page.status === LIST_STATUS.READY,
    values.page,
    lists.page.total,
    values.limit,
    replacePage,
  );
  const isUnfiltered = !view.hasFilters && view.filter.search === null;
  const counts = useTabCounts(view.filter, 0, isUnfiltered);
  orderCountsStore.useOrderCountsOwner(isUnfiltered);
  const courier = useCourierName(view.filter.courierId, lists.items);
  const { reloadList } = lists;
  const reloadCounts = counts.reload;
  const live = useManagerLiveRefresh(
    view,
    isDesktop,
    lists.isFirstPage,
    values.page,
    listParamsKey(values, ORDERS_PARAMS_CONFIG),
    reloadList,
    reloadCounts,
    resetUntil,
    update,
  );
  const refresh = useCallback(() => {
    reloadList();
    reloadCounts();
  }, [reloadList, reloadCounts]);

  return {
    params,
    view,
    page: lists.page,
    feed: lists.feed,
    counts: counts.counts,
    newCount: live.newCount,
    showNew: live.showNew,
    refresh,
    changeParams: update,
    changeLimit: setLimit,
    courierName: courier.courierName,
    rememberCourier: courier.rememberCourier,
  };
}
