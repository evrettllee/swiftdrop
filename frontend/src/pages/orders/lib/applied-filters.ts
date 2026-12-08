import type { OrdersParams } from '../config/list-params';
import { FILTER_TEXTS } from '../config/texts';
import { periodChipValue } from './period-labels';

export type AppliedFilter = {
  id: 'search' | 'period' | 'unrated';
  name: string;
  value: string;
  reset: Partial<OrdersParams>;
};

export function appliedFilters(params: OrdersParams, now: Date): AppliedFilter[] {
  const result: AppliedFilter[] = [];
  const period = periodChipValue(params, now);

  if (params.q !== null) {
    result.push({ id: 'search', name: FILTER_TEXTS.SEARCH, value: params.q, reset: { q: null } });
  }

  if (period !== null) {
    result.push({
      id: 'period',
      name: FILTER_TEXTS.PERIOD,
      value: period,
      reset: { from: null, to: null },
    });
  }

  if (params.unrated) {
    result.push({
      id: 'unrated',
      name: FILTER_TEXTS.UNRATED_NAME,
      value: FILTER_TEXTS.UNRATED_VALUE,
      reset: { unrated: false },
    });
  }

  return result;
}
