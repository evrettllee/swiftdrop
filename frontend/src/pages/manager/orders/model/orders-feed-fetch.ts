import {
  getManagerOrdersCursorPage,
  getManagerOrdersPage,
  isKeysetManagerOrdersSort,
  LIST_CURSOR_FIRST,
  type ManagerOrderListItem,
  type ManagerOrdersListQuery,
} from '@/shared/staff-api';
import { fetchOutcome, type FetchOutcome } from './orders-fetch';

export type OrdersFeedPageData = {
  items: ManagerOrderListItem[];
  total: number;
  nextCursor: string | null;
  page: number;
  until: number | null;
};

export async function fetchOrdersFeedFirst(
  query: ManagerOrdersListQuery,
  limit: number,
  signal: AbortSignal,
): Promise<FetchOutcome<OrdersFeedPageData>> {
  if (isKeysetManagerOrdersSort(query.sort)) {
    const result = await fetchOutcome(() =>
      getManagerOrdersCursorPage(
        query,
        { mode: 'cursor', cursor: LIST_CURSOR_FIRST, limit },
        signal,
      ),
    );

    return result.data === null
      ? { data: null, message: result.message }
      : {
          data: {
            items: result.data.items,
            total: result.data.total ?? result.data.items.length,
            nextCursor: result.data.nextCursor,
            page: 1,
            until: null,
          },
          message: null,
        };
  }

  const result = await fetchOutcome(() =>
    getManagerOrdersPage(query, { mode: 'page', page: 1, limit, until: null }, signal),
  );

  return result.data === null
    ? { data: null, message: result.message }
    : {
        data: {
          items: result.data.items,
          total: result.data.total,
          nextCursor: null,
          page: result.data.page,
          until: result.data.until,
        },
        message: null,
      };
}

export async function fetchOrdersFeedNext(
  query: ManagerOrdersListQuery,
  limit: number,
  cursor: string | null,
  page: number,
  until: number | null,
  signal: AbortSignal,
): Promise<FetchOutcome<OrdersFeedPageData>> {
  if (isKeysetManagerOrdersSort(query.sort) && cursor !== null) {
    const result = await fetchOutcome(() =>
      getManagerOrdersCursorPage(query, { mode: 'cursor', cursor, limit }, signal),
    );

    return result.data === null
      ? { data: null, message: result.message }
      : {
          data: {
            items: result.data.items,
            total: result.data.total ?? 0,
            nextCursor: result.data.nextCursor,
            page,
            until,
          },
          message: null,
        };
  }

  const nextPage = page + 1;
  const result = await fetchOutcome(() =>
    getManagerOrdersPage(query, { mode: 'page', page: nextPage, limit, until }, signal),
  );

  return result.data === null
    ? { data: null, message: result.message }
    : {
        data: {
          items: result.data.items,
          total: result.data.total,
          nextCursor: null,
          page: result.data.page,
          until: result.data.until,
        },
        message: null,
      };
}
