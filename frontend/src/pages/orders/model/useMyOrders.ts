import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router';
import { DESKTOP_MEDIA_QUERY, LIST_COLLECTION, LIST_STATUS } from '@/shared/config';
import { useMediaQuery, useTabResume } from '@/shared/lib/dom';
import { useCollectionListParams, usePageBoundsClamp } from '@/shared/lib/list-params';
import { useSocketReconnect } from '@/shared/realtime';
import type { OrdersQuery } from '../api/list-orders';
import { ORDERS_TAB, type OrdersTab } from '../config/list';
import { ORDERS_PARAMS_CONFIG, type OrdersParams } from '../config/list-params';
import { withoutLegacyFilter } from '../lib/legacy-filter';
import { useOrderCounts } from './useOrderCounts';
import { useOrdersFeed } from './useOrdersFeed';
import { useOrdersPage } from './useOrdersPage';

function useLegacyFilter(): boolean {
  const [searchParams, setSearchParams] = useSearchParams();
  const converted = useMemo(() => withoutLegacyFilter(searchParams), [searchParams]);

  useEffect(() => {
    if (converted !== null) {
      setSearchParams(converted, { replace: true });
    }
  }, [converted, setSearchParams]);

  return converted !== null;
}

export function useMyOrders() {
  const isLegacy = useLegacyFilter();
  const params = useCollectionListParams<OrdersParams>(
    ORDERS_PARAMS_CONFIG,
    LIST_COLLECTION.CLIENT_ORDERS,
  );
  const isDesktop = useMediaQuery(DESKTOP_MEDIA_QUERY);
  const [reloadToken, setReloadToken] = useState(0);
  const { status, unrated, q, from, to, sort, page, limit } = params.values;
  const query = useMemo<OrdersQuery>(
    () => ({ status, unrated, q, from, to, sort }),
    [status, unrated, q, from, to, sort],
  );
  const pages = useOrdersPage({
    query,
    page,
    pageSize: limit,
    until: params.until,
    onUntil: params.setUntil,
    isEnabled: isDesktop && !isLegacy,
    reloadToken,
  });
  const feed = useOrdersFeed({
    query,
    pageSize: limit,
    isEnabled: !isDesktop && !isLegacy,
    reloadToken,
  });
  usePageBoundsClamp(
    pages.status === LIST_STATUS.READY && isDesktop && !isLegacy,
    page,
    pages.total,
    limit,
    params.replacePage,
  );
  const counts = useOrderCounts(query, reloadToken);
  const tab: OrdersTab = status ?? ORDERS_TAB.ALL;
  const list = isDesktop ? pages : feed;
  const isEmpty = list.status === LIST_STATUS.READY && list.items.length === 0;
  const resetUntil = params.resetUntil;
  const refresh = useCallback(() => {
    resetUntil();
    setReloadToken((token) => token + 1);
  }, [resetUntil]);
  useTabResume(refresh);
  useSocketReconnect(refresh);

  return { params, isDesktop, query, tab, pages, feed, counts, isEmpty, refresh };
}

export type MyOrders = ReturnType<typeof useMyOrders>;
