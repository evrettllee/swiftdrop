import { useEffect, useState } from 'react';
import {
  type AnalyticsPeriodQuery,
  DEFAULT_SERVICE_FAILURE_SORT,
  getAdminServiceFailures,
  isTooManyRequests,
  type ServiceFailureSort,
  type ServiceFailuresPage,
} from '@/shared/analytics-api';
import { getApiErrorMessage } from '@/shared/api';
import { LIST_COLLECTION, type ListPageSize, LIST_STATUS, type ListStatus } from '@/shared/config';
import { totalPagesOf, usePageBoundsClamp, usePageSizePreference } from '@/shared/lib/list-params';
import { ADMIN_ANALYTICS_TEXTS } from '../config/texts';

type Answer = {
  key: string;
  status: ListStatus;
  data: ServiceFailuresPage | null;
  error: string | null;
};

function useServiceFailuresLoad(
  period: AnalyticsPeriodQuery,
  sort: ServiceFailureSort,
  page: number,
  pageSize: ListPageSize,
  reloadTick: number,
): [string, Answer] {
  const key = `${period.from}:${period.to}|${sort}|${page}|${pageSize}|${reloadTick}`;
  const [answer, setAnswer] = useState<Answer>({
    key: '',
    status: LIST_STATUS.LOADING,
    data: null,
    error: null,
  });

  useEffect(() => {
    const controller = new AbortController();

    getAdminServiceFailures(
      { from: period.from, to: period.to, sort, page, limit: pageSize },
      { signal: controller.signal },
    ).then(
      (data) => {
        if (!controller.signal.aborted) {
          setAnswer({ key, status: LIST_STATUS.READY, data, error: null });
        }
      },
      (error: unknown) => {
        if (controller.signal.aborted) {
          return;
        }
        const message = isTooManyRequests(error)
          ? ADMIN_ANALYTICS_TEXTS.TOO_MANY
          : getApiErrorMessage(error, ADMIN_ANALYTICS_TEXTS.LOAD_FAILED);

        setAnswer((prev) => ({ key, status: LIST_STATUS.ERROR, data: prev.data, error: message }));
      },
    );

    return () => controller.abort();
  }, [key, period.from, period.to, sort, page, pageSize]);

  return [key, answer];
}

export function useServiceFailures(period: AnalyticsPeriodQuery) {
  const [sort, setSortState] = useState<ServiceFailureSort>(DEFAULT_SERVICE_FAILURE_SORT);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSizeState] = usePageSizePreference(
    LIST_COLLECTION.ADMIN_ANALYTICS_FAILURES,
  );
  const [reloadTick, setReloadTick] = useState(0);
  const [periodBound, setPeriodBound] = useState(`${period.from}:${period.to}`);
  const currentPeriodKey = `${period.from}:${period.to}`;

  if (periodBound !== currentPeriodKey) {
    setPeriodBound(currentPeriodKey);
    if (page !== 1) {
      setPage(1);
    }
  }

  const effectivePage = periodBound === currentPeriodKey ? page : 1;
  const [key, answer] = useServiceFailuresLoad(period, sort, effectivePage, pageSize, reloadTick);
  const current = answer.key === key ? answer : null;
  const total = current?.data?.total ?? answer.data?.total ?? 0;

  usePageBoundsClamp(
    current?.status === LIST_STATUS.READY,
    effectivePage,
    total,
    pageSize,
    setPage,
  );

  return {
    status: current?.status ?? LIST_STATUS.LOADING,
    items: current?.data?.items ?? answer.data?.items ?? [],
    hasData: (current?.data ?? answer.data) !== null,
    total,
    page: effectivePage,
    totalPages: totalPagesOf(total, pageSize),
    pageSize,
    sort,
    error: current?.error ?? null,
    setPage,
    setPageSize: (next: ListPageSize) => {
      setPageSizeState(next);
      setPage(1);
    },
    setSort: (next: ServiceFailureSort) => {
      setSortState(next);
      setPage(1);
    },
    retry: () => setReloadTick((count) => count + 1),
  };
}
