import { z } from 'zod';
import {
  listSortParamSchema,
  resolveListQuery,
  unknownParameterError,
} from '@/common/schemas/list-query.schema';
import { listPaginationShape } from '@/common/schemas/pagination.schema';
import type { PagePagination } from '@/common/types/page.types';
import { MANAGER_COURIERS_PAGE_SIZE_DEFAULT } from '../constants/manager-couriers-map.constants';
import { MANAGER_COURIERS_SORT_SPEC } from '../utils/manager-couriers-sort';
import { couriersFilterShape, toCouriersFilters } from './manager-couriers-map.dto';

const PAGE_MODE: PagePagination['mode'] = 'page';
const { page, limit, until } = listPaginationShape(MANAGER_COURIERS_PAGE_SIZE_DEFAULT);

export const managerCouriersSchema = z
  .strictObject(
    {
      ...couriersFilterShape,
      sort: listSortParamSchema,
      page,
      limit,
      until,
    },
    { error: unknownParameterError },
  )
  .transform((query, ctx) => {
    const list = resolveListQuery(
      { page: query.page, limit: query.limit, until: query.until, sort: query.sort },
      MANAGER_COURIERS_SORT_SPEC,
      ctx,
    );

    if (!list || list.pagination.mode !== PAGE_MODE) {
      return z.NEVER;
    }

    return {
      pagination: list.pagination,
      sort: list.sort,
      filters: toCouriersFilters(query),
    };
  });

export type ManagerCouriersDto = z.infer<typeof managerCouriersSchema>;
