import { getApiErrorMessage, type OrderListItem } from '@/shared/api';
import type { ListPageSize } from '@/shared/config';
import { usePagedList } from '@/shared/lib/list-feed';
import { getOrdersPage, type OrdersPage, type OrdersQuery } from '../api/list-orders';
import { ORDERS_TEXTS } from '../config/texts';

function messageOf(error: unknown): string {
  return getApiErrorMessage(error, ORDERS_TEXTS.LIST_FAILED);
}

type OrdersPageOptions = {
  query: OrdersQuery;
  page: number;
  pageSize: ListPageSize;
  until: number | null;
  onUntil: (until: number | null) => void;
  isEnabled: boolean;
  reloadToken?: number;
};

export function useOrdersPage({
  query,
  page,
  pageSize,
  until,
  onUntil,
  isEnabled,
  reloadToken = 0,
}: OrdersPageOptions) {
  return usePagedList<OrderListItem, OrdersPage>({
    key: `${JSON.stringify(query)}:${pageSize}:${reloadToken}`,
    page,
    pageSize,
    until,
    onUntil,
    isEnabled,
    load: (pageNumber, bound, signal) =>
      getOrdersPage(query, pageNumber, signal, { limit: pageSize, until: bound }),
    messageOf,
  });
}
