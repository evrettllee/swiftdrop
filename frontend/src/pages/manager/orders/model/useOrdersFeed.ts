import {
  type Dispatch,
  type SetStateAction,
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react';
import {
  isKeysetManagerOrdersSort,
  type ManagerOrderListItem,
  type ManagerOrdersListQuery,
} from '@/shared/staff-api';
import { LIST_STATUS, type ListStatus } from '@/shared/config';
import type { FetchOutcome } from './orders-fetch';
import {
  fetchOrdersFeedFirst,
  fetchOrdersFeedNext,
  type OrdersFeedPageData,
} from './orders-feed-fetch';

type FeedState = {
  key: string;
  status: ListStatus;
  items: ManagerOrderListItem[];
  total: number;
  nextCursor: string | null;
  page: number;
  until: number | null;
  message: string | null;
};

const NO_FEED: FeedState = {
  key: '',
  status: LIST_STATUS.LOADING,
  items: [],
  total: 0,
  nextCursor: null,
  page: 1,
  until: null,
  message: null,
};

function firstFeed(key: string, outcome: FetchOutcome<OrdersFeedPageData>): FeedState {
  return outcome.data === null
    ? { ...NO_FEED, key, status: LIST_STATUS.ERROR, message: outcome.message }
    : {
        key,
        status: LIST_STATUS.READY,
        items: outcome.data.items,
        total: outcome.data.total,
        nextCursor: outcome.data.nextCursor,
        page: outcome.data.page,
        until: outcome.data.until,
        message: null,
      };
}

function nextFeed(previous: FeedState, outcome: FetchOutcome<OrdersFeedPageData>): FeedState {
  return outcome.data === null
    ? { ...previous, status: LIST_STATUS.ERROR, message: outcome.message }
    : {
        ...previous,
        status: LIST_STATUS.READY,
        items: [...previous.items, ...outcome.data.items],
        total: outcome.data.total || previous.total,
        nextCursor: outcome.data.nextCursor,
        page: outcome.data.page,
        until: outcome.data.until,
      };
}

function hasMoreItems(feed: FeedState, query: ManagerOrdersListQuery): boolean {
  return isKeysetManagerOrdersSort(query.sort)
    ? feed.nextCursor !== null
    : feed.items.length < feed.total;
}

type FeedRequest = { key: string; query: ManagerOrdersListQuery; limit: number };

function useShowMore(
  feed: FeedState,
  request: FeedRequest,
  setFeed: Dispatch<SetStateAction<FeedState>>,
) {
  const moreRef = useRef<AbortController | null>(null);

  useEffect(() => () => moreRef.current?.abort(), [request.key]);

  return useCallback(() => {
    if (feed.key !== request.key || !hasMoreItems(feed, request.query)) {
      return;
    }

    moreRef.current?.abort();
    const controller = new AbortController();
    moreRef.current = controller;
    setFeed((previous) => ({ ...previous, status: LIST_STATUS.LOADING, message: null }));

    void fetchOrdersFeedNext(
      request.query,
      request.limit,
      feed.nextCursor,
      feed.page,
      feed.until,
      controller.signal,
    ).then((outcome) => {
      if (!controller.signal.aborted) {
        setFeed((previous) =>
          previous.key === request.key ? nextFeed(previous, outcome) : previous,
        );
      }
    });
  }, [feed, request, setFeed]);
}

type OrdersFeedOptions = {
  query: ManagerOrdersListQuery;
  limit: number;
  isEnabled: boolean;
};

export function useOrdersFeed({ query, limit, isEnabled }: OrdersFeedOptions) {
  const [reloads, setReloads] = useState(0);
  const [feed, setFeed] = useState<FeedState>(NO_FEED);
  const key = JSON.stringify([query, limit, reloads]);
  const request = { key, query, limit };

  useEffect(() => {
    if (!isEnabled) {
      return undefined;
    }

    const controller = new AbortController();

    void fetchOrdersFeedFirst(query, limit, controller.signal).then((outcome) => {
      if (!controller.signal.aborted) {
        setFeed(firstFeed(key, outcome));
      }
    });

    return () => controller.abort();
  }, [key, query, limit, isEnabled]);

  const showMore = useShowMore(feed, request, setFeed);
  const reload = useCallback(() => setReloads((count) => count + 1), []);
  const isCurrent = feed.key === key;

  return {
    status: isCurrent ? feed.status : LIST_STATUS.LOADING,
    items: isCurrent ? feed.items : [],
    total: isCurrent ? feed.total : 0,
    message: isCurrent ? feed.message : null,
    hasMore: isCurrent && hasMoreItems(feed, query),
    hasExtraPages: isCurrent && feed.items.length > limit,
    showMore,
    reload,
  };
}
