import { z } from 'zod';
import {
  LIST_FIRST_PAGE,
  LIST_OFFSET_MAX,
  LIST_SORT_SEPARATOR,
  LIST_VALIDATION_MESSAGES,
  SORT_DIRECTION_VALUES,
} from '@/common/constants/list.constants';
import type { SortDirection } from '@/common/database/list-sort';
import {
  listPeriodShape,
  listSortParamSchema,
  unknownParameterError,
} from '@/common/schemas/list-query.schema';
import { listPaginationShape } from '@/common/schemas/pagination.schema';
import { checkPeriod } from '@/modules/manager/dto/manager-analytics.dto';
import {
  SERVICE_FAILURE_DEFAULT_SORT,
  SERVICE_FAILURE_SORT_KEYS,
  SERVICE_FAILURES_PAGE_SIZE_DEFAULT,
  type ServiceFailureSortKey,
} from '../constants/admin-analytics.constants';
import type { ServiceFailureSort } from '../types/admin-analytics.types';

export function parseServiceFailureSort(raw: string | undefined): ServiceFailureSort | null {
  if (raw === undefined) {
    return SERVICE_FAILURE_DEFAULT_SORT;
  }

  const [key, direction, ...rest] = raw.split(LIST_SORT_SEPARATOR);
  const isKey = (SERVICE_FAILURE_SORT_KEYS as readonly string[]).includes(key);
  const isDirection = (SORT_DIRECTION_VALUES as readonly string[]).includes(direction);

  return isKey && isDirection && rest.length === 0
    ? { key: key as ServiceFailureSortKey, direction: direction as SortDirection }
    : null;
}

const { page, limit } = listPaginationShape(SERVICE_FAILURES_PAGE_SIZE_DEFAULT);

export const serviceFailuresSchema = z
  .strictObject(
    { ...listPeriodShape, sort: listSortParamSchema, page, limit },
    { error: unknownParameterError },
  )
  .superRefine(checkPeriod)
  .transform((query, ctx) => {
    const sort = parseServiceFailureSort(query.sort);
    const pageNumber = query.page ?? LIST_FIRST_PAGE;

    if (sort === null) {
      ctx.addIssue({
        code: 'custom',
        path: ['sort'],
        message: LIST_VALIDATION_MESSAGES.SORT_INVALID,
      });

      return z.NEVER;
    }

    if ((pageNumber - LIST_FIRST_PAGE) * query.limit > LIST_OFFSET_MAX) {
      ctx.addIssue({ code: 'custom', path: ['page'], message: LIST_VALIDATION_MESSAGES.TOO_DEEP });

      return z.NEVER;
    }

    return { from: query.from, to: query.to, sort, page: pageNumber, limit: query.limit };
  });

export type ServiceFailuresDto = z.infer<typeof serviceFailuresSchema>;
