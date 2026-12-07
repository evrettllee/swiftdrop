import { useMemo, useState } from 'react';
import {
  ANALYTICS_DEFAULT_COURIER_SORT,
  type AnalyticsCourierSort,
  type AnalyticsPeriodQuery,
  getAnalyticsCouriers,
  getAnalyticsSummary,
} from '@/shared/analytics-api';
import { useListParams } from '@/shared/lib/list-params';
import { TOP_COURIERS_LIMIT } from '../config/analytics';
import { PERIOD_PARAMS_CONFIG } from '../config/params';
import { MANAGER_ANALYTICS_TEXTS, PERIOD_TEXTS } from '../config/texts';
import { useAnalyticsPeriod } from '@/features/analytics-period';
import { useAnalyticsRequest } from './useAnalyticsRequest';

function loadSummary(query: AnalyticsPeriodQuery, signal: AbortSignal) {
  return getAnalyticsSummary(query, { signal });
}

function loadTopCouriers(
  query: AnalyticsPeriodQuery & { sort: AnalyticsCourierSort },
  signal: AbortSignal,
) {
  return getAnalyticsCouriers(
    { ...query, page: 1, limit: TOP_COURIERS_LIMIT },
    { signal },
  );
}

export function useAnalyticsPage() {
  const { values, update } = useListParams(PERIOD_PARAMS_CONFIG);
  const period = useAnalyticsPeriod(values, update, { tooLong: PERIOD_TEXTS.TOO_LONG });
  const [courierSort, setCourierSort] = useState<AnalyticsCourierSort>(
    ANALYTICS_DEFAULT_COURIER_SORT,
  );
  const periodRequest = period.request;
  const couriersRequest = useMemo(
    () =>
      periodRequest === null
        ? null
        : {
            key: `${periodRequest.key}|${courierSort}`,
            query: { ...periodRequest.query, sort: courierSort },
          },
    [periodRequest, courierSort],
  );
  const summary = useAnalyticsRequest(
    periodRequest,
    loadSummary,
    MANAGER_ANALYTICS_TEXTS.LOAD_FAILED,
  );
  const couriers = useAnalyticsRequest(
    couriersRequest,
    loadTopCouriers,
    MANAGER_ANALYTICS_TEXTS.COURIERS_FAILED,
  );

  return { period, summary, couriers, courierSort, setCourierSort };
}
