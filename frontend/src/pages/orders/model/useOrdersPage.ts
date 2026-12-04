import { getApiErrorMessage, type OrderListItem } from '@/shared/api';
import { usePagedList } from '@/shared/lib/list-feed';
import { LIST_PAGE_SIZE } from '@/shared/lib/list-params';
import { getOrdersPage, type OrdersPage, type OrdersQuery } from '../api/list-orders';
import { ORDERS_TEXTS } from '../config/texts';

function messageOf(error: unknown): string {
  return getApiErrorMessage(error, ORDERS_TEXTS.LIST_FAILED);
}

type OrdersPageOptions = {
  query: OrdersQuery;
  page: number;
  until: number | null;
  onUntil: (until: number | null) => void;
  isEnabled: boolean;
  reloadToken?: number;
};

export function useOrdersPage({
  query,
  page,
  until,
  onUntil,
  isEnabled,
  reloadToken = 0,
}: OrdersPageOptions) {
  return usePagedList<OrderListItem, OrdersPage>({
    key: `${JSON.stringify(query)}:${reloadToken}`,
    page,
    pageSize: LIST_PAGE_SIZE,
    until,
    onUntil,
    isEnabled,
    load: (pageNumber, bound, signal) => getOrdersPage(query, pageNumber, signal, { until: bound }),
    messageOf,
  });
}
