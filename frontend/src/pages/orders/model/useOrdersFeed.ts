import { getApiErrorMessage, type OrderListItem } from '@/shared/api';
import type { ListPageSize } from '@/shared/config';
import { createFeedCache, useCursorFeed } from '@/shared/lib/list-feed';
import { getOrdersCursorPage, type OrdersCursorPage, type OrdersQuery } from '../api/list-orders';
import { ORDERS_TEXTS } from '../config/texts';

const ORDERS_FEED_CACHE = createFeedCache<OrderListItem, OrdersCursorPage>();

function messageOf(error: unknown): string {
  return getApiErrorMessage(error, ORDERS_TEXTS.LIST_FAILED);
}

type OrdersFeedOptions = {
  query: OrdersQuery;
  pageSize: ListPageSize;
  isEnabled: boolean;
  reloadToken?: number;
};

export function useOrdersFeed({ query, pageSize, isEnabled, reloadToken = 0 }: OrdersFeedOptions) {
  return useCursorFeed<OrderListItem, OrdersCursorPage>({
    key: `${JSON.stringify(query)}:${pageSize}:${reloadToken}`,
    isEnabled,
    load: (cursor, signal) => getOrdersCursorPage(query, cursor, signal, pageSize),
    messageOf,
    cache: ORDERS_FEED_CACHE,
  });
}
