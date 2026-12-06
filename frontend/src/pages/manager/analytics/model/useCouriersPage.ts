import { useMemo } from 'react';
import {
  type AnalyticsCourierSort,
  type AnalyticsCouriersQuery,
  getAnalyticsCouriers,
} from '@/shared/analytics-api';
import { LIST_COLLECTION } from '@/shared/config';
import { useCollectionListParams, usePageBoundsClamp } from '@/shared/lib/list-params';
import { COURIERS_PARAMS_CONFIG } from '../config/params';
import { MANAGER_ANALYTICS_TEXTS, PERIOD_TEXTS } from '../config/texts';
import { useAnalyticsPeriod } from '@/features/analytics-period';
import { useAnalyticsRequest } from './useAnalyticsRequest';

function loadCouriers(query: AnalyticsCouriersQuery, signal: AbortSignal) {
  return getAnalyticsCouriers(query, { signal });
}

export function useCouriersPage() {
  const { values, update, setLimit, replacePage } = useCollectionListParams(
    COURIERS_PARAMS_CONFIG,
    LIST_COLLECTION.MANAGER_ANALYTICS_COURIERS,
  );
  const period = useAnalyticsPeriod(values, update, { tooLong: PERIOD_TEXTS.TOO_LONG });
  const { sort, page, limit } = values;
  const periodRequest = period.request;

  const request = useMemo(
    () =>
      periodRequest === null
        ? null
        : {
            key: `${periodRequest.key}|${sort}|${page}|${limit}`,
            query: { ...periodRequest.query, sort, page, limit },
          },
    [periodRequest, sort, page, limit],
  );

  const couriers = useAnalyticsRequest(
    request,
    loadCouriers,
    MANAGER_ANALYTICS_TEXTS.COURIERS_FAILED,
  );

  usePageBoundsClamp(
    couriers.data !== null && couriers.failure === null,
    page,
    couriers.data?.total ?? 0,
    limit,
    replacePage,
  );

  return {
    period,
    couriers,
    sort,
    page,
    limit,
    setLimit,
    setSort: (next: AnalyticsCourierSort) => update({ sort: next }),
    setPage: (next: number) => update({ page: next }),
  };
}
