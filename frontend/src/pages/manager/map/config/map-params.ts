import { z } from 'zod';
import { VEHICLE_TYPE_ORDER } from '@/entities/courier';
import { VEHICLE_TYPE, type VehicleType } from '@/shared/api';
import { DEFAULT_LIST_PAGE_SIZE, type ListPageSize } from '@/shared/config';
import { listPageSizeSchema, type ListParamsConfig } from '@/shared/lib/list-params';
import {
  DEFAULT_MANAGER_COURIERS_SORT,
  LIST_VALUES_SEPARATOR,
  MANAGER_SEARCH_MAX_LENGTH,
  type ManagerCourierSort,
  managerCourierSortSchema,
} from '@/shared/staff-api';
import { MAP_FILTER, type MapFilter } from './map';

const FIRST_PAGE = 1;
const PAGE_KEY = 'page';

export type MapParams = {
  state: MapFilter | null;
  vehicleType: readonly VehicleType[];
  q: string | null;
  sort: ManagerCourierSort;
  page: number;
  limit: ListPageSize;
};

export const MAP_PARAMS_CONFIG: ListParamsConfig<MapParams> = {
  schema: z.object({
    state: z.enum(MAP_FILTER),
    vehicleType: z
      .string()
      .transform((raw) => [...new Set(raw.split(LIST_VALUES_SEPARATOR))])
      .pipe(z.array(z.enum(VEHICLE_TYPE)).min(1))
      .transform((list) => VEHICLE_TYPE_ORDER.filter((item) => list.includes(item))),
    q: z.string().trim().min(1).max(MANAGER_SEARCH_MAX_LENGTH),
    sort: managerCourierSortSchema,
    page: z.coerce.number().int().min(FIRST_PAGE),
    limit: listPageSizeSchema,
  }),
  defaults: {
    state: null,
    vehicleType: [],
    q: null,
    sort: DEFAULT_MANAGER_COURIERS_SORT,
    page: FIRST_PAGE,
    limit: DEFAULT_LIST_PAGE_SIZE,
  },
  pageKey: PAGE_KEY,
  searchKey: 'q',
};
