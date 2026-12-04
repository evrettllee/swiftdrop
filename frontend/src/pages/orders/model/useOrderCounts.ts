import { useEffect, useMemo, useState } from 'react';
import { countOrders, type OrdersQuery } from '../api/list-orders';
import { ORDERS_TAB, ORDERS_TABS, type OrdersTab } from '../config/list';

export type OrderCounts = Record<OrdersTab, number | null> & {
  unratedAll: number | null;
};

const UNKNOWN_COUNTS: OrderCounts = {
  active: null,
  finished: null,
  cancelled: null,
  all: null,
  unratedAll: null,
};

type CountsAnswer = { key: string; counts: OrderCounts };

export function useOrderCounts(
  { unrated, q, from, to }: OrdersQuery,
  reloadToken = 0,
): OrderCounts {
  const [answer, setAnswer] = useState<CountsAnswer | null>(null);
  const base = useMemo<OrdersQuery>(
    () => ({ status: null, unrated, q, from, to, sort: null }),
    [unrated, q, from, to],
  );
  const key = `${JSON.stringify(base)}:${reloadToken}`;

  useEffect(() => {
    const controller = new AbortController();

    Promise.all([
      ...ORDERS_TABS.map((tab) =>
        countOrders({ ...base, status: tab === ORDERS_TAB.ALL ? null : tab }, controller.signal),
      ),
      countOrders(
        { status: null, unrated: true, q: null, from: null, to: null, sort: null },
        controller.signal,
      ),
    ]).then(
      ([active, finished, cancelled, all, unratedAll]) => {
        if (!controller.signal.aborted) {
          setAnswer({ key, counts: { active, finished, cancelled, all, unratedAll } });
        }
      },
      () => undefined,
    );

    return () => controller.abort();
  }, [base, key]);

  return answer?.key === key ? answer.counts : UNKNOWN_COUNTS;
}

export function useDraftCount(query: OrdersQuery | null, delayMs: number): number | null {
  const [answer, setAnswer] = useState<{ query: OrdersQuery; count: number } | null>(null);

  useEffect(() => {
    if (query === null) {
      return undefined;
    }

    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      countOrders(query, controller.signal).then(
        (count) => {
          if (!controller.signal.aborted) {
            setAnswer({ query, count });
          }
        },
        () => undefined,
      );
    }, delayMs);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [query, delayMs]);

  return answer !== null && answer.query === query ? answer.count : null;
}
