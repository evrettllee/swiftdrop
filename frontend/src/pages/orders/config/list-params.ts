import { z } from 'zod';
import { DEFAULT_LIST_PAGE_SIZE, type ListPageSize } from '@/shared/config';
import { isCalendarDate, PERIOD_PRESET, type PeriodPreset } from '@/shared/lib/calendar';
import { type ListParamsConfig, listPageSizeSchema } from '@/shared/lib/list-params';
import type { PeriodDraftOf } from '@/shared/ui/period-picker';
import {
  ORDER_STATUS_GROUP,
  ORDERS_FIRST_PAGE,
  ORDERS_PAGE_MAX,
  ORDERS_SEARCH_MAX_LENGTH,
  ORDERS_SORT,
  type OrderStatusGroup,
  type OrdersSort,
} from './list';

const dateParam = z.string().refine(isCalendarDate);

export type OrdersParams = {
  status: OrderStatusGroup | null;
  unrated: boolean;
  q: string | null;
  from: string | null;
  to: string | null;
  sort: OrdersSort | null;
  page: number;
  limit: ListPageSize;
};

const booleanParam = z.enum(['true', 'false']).transform((value) => value === 'true');

export const ORDERS_PARAMS_CONFIG: ListParamsConfig<OrdersParams> = {
  schema: z.object({
    status: z.enum(ORDER_STATUS_GROUP),
    unrated: booleanParam,
    q: z.string().trim().min(1).max(ORDERS_SEARCH_MAX_LENGTH),
    from: dateParam,
    to: dateParam,
    sort: z.enum(ORDERS_SORT),
    page: z.coerce.number().int().min(ORDERS_FIRST_PAGE).max(ORDERS_PAGE_MAX),
    limit: listPageSizeSchema,
  }),
  defaults: {
    status: null,
    unrated: false,
    q: null,
    from: null,
    to: null,
    sort: null,
    page: ORDERS_FIRST_PAGE,
    limit: DEFAULT_LIST_PAGE_SIZE,
  },
  pageKey: 'page',
  searchKey: 'q',
};

export const DEFAULT_PERIOD_DRAFT: PeriodDraftOf<PeriodPreset> = {
  preset: PERIOD_PRESET.ALL,
  from: ORDERS_PARAMS_CONFIG.defaults.from,
  to: ORDERS_PARAMS_CONFIG.defaults.to,
};

export const FILTERS_RESET: Partial<OrdersParams> = {
  unrated: false,
  q: null,
  from: null,
  to: null,
};
