import { z } from 'zod';
import { ROLE } from '@/common/enums/role.enum';
import { DB_INTEGER_MAX } from '@/common/constants/database.constants';
import { SORT_DIRECTION } from '@/common/constants/list.constants';
import {
  csvEnumSchema,
  listSearchSchema,
  resolveListQuery,
  unknownParameterError,
} from '@/common/schemas/list-query.schema';
import { listPaginationShape } from '@/common/schemas/pagination.schema';
import {
  ADMIN_USER_SORT,
  ADMIN_USER_SORT_KEY,
  ADMIN_USER_SORT_VALUES,
  ADMIN_USERS_PAGE_SIZE_DEFAULT,
  ADMIN_VEHICLE_FILTER_VALUES,
  ADMIN_USERS_VALIDATION_MESSAGES as MESSAGES,
  DEFAULT_USER_STATUSES,
  MANAGED_ROLES,
  USER_STATUS_VALUES,
} from '../constants/admin-users.constants';
import type { AdminUserSort } from '../types/admin-users.types';
import { ADMIN_USERS_SORT_SPEC } from '../utils/admin-users-sort';
import { parseUserSearch } from '../utils/user-search';

const LIST_SORT_OF: Record<AdminUserSort, string> = {
  [ADMIN_USER_SORT.NEWEST]: `${ADMIN_USER_SORT_KEY.CREATED_AT}:${SORT_DIRECTION.DESC}`,
  [ADMIN_USER_SORT.OLDEST]: `${ADMIN_USER_SORT_KEY.CREATED_AT}:${SORT_DIRECTION.ASC}`,
  [ADMIN_USER_SORT.NAME]: `${ADMIN_USER_SORT_KEY.NAME}:${SORT_DIRECTION.ASC}`,
  [ADMIN_USER_SORT.NAME_DESC]: `${ADMIN_USER_SORT_KEY.NAME}:${SORT_DIRECTION.DESC}`,
  [ADMIN_USER_SORT.PHONE]: `${ADMIN_USER_SORT_KEY.PHONE}:${SORT_DIRECTION.ASC}`,
  [ADMIN_USER_SORT.PHONE_DESC]: `${ADMIN_USER_SORT_KEY.PHONE}:${SORT_DIRECTION.DESC}`,
  [ADMIN_USER_SORT.VEHICLE]: `${ADMIN_USER_SORT_KEY.VEHICLE}:${SORT_DIRECTION.ASC}`,
  [ADMIN_USER_SORT.VEHICLE_DESC]: `${ADMIN_USER_SORT_KEY.VEHICLE}:${SORT_DIRECTION.DESC}`,
  [ADMIN_USER_SORT.ORDERS]: `${ADMIN_USER_SORT_KEY.ORDERS}:${SORT_DIRECTION.ASC}`,
  [ADMIN_USER_SORT.ORDERS_DESC]: `${ADMIN_USER_SORT_KEY.ORDERS}:${SORT_DIRECTION.DESC}`,
  [ADMIN_USER_SORT.STATUS]: `${ADMIN_USER_SORT_KEY.STATUS}:${SORT_DIRECTION.ASC}`,
  [ADMIN_USER_SORT.STATUS_DESC]: `${ADMIN_USER_SORT_KEY.STATUS}:${SORT_DIRECTION.DESC}`,
};

const { page, limit, until } = listPaginationShape(ADMIN_USERS_PAGE_SIZE_DEFAULT);

const filterShape = {
  status: csvEnumSchema(USER_STATUS_VALUES).optional(),
  q: listSearchSchema.transform(parseUserSearch).optional(),
};

function filtersOf(raw: z.infer<z.ZodObject<typeof filterShape>>) {
  return { statuses: raw.status ?? [...DEFAULT_USER_STATUSES], search: raw.q ?? null };
}

export const adminUsersSchema = z
  .strictObject(
    {
      ...filterShape,
      role: z.enum(MANAGED_ROLES, { error: MESSAGES.ROLE_INVALID }),
      sort: z.enum(ADMIN_USER_SORT_VALUES, { error: MESSAGES.SORT_INVALID }).optional(),
      vehicle: csvEnumSchema(ADMIN_VEHICLE_FILTER_VALUES).optional(),
      page,
      limit,
      until,
    },
    { error: unknownParameterError },
  )
  .transform((query, ctx) => {
    if (query.vehicle !== undefined && query.role !== ROLE.COURIER) {
      ctx.addIssue({ code: 'custom', path: ['vehicle'], message: MESSAGES.VEHICLE_COURIERS_ONLY });

      return z.NEVER;
    }

    const sort = query.sort ?? ADMIN_USER_SORT.NEWEST;
    const list = resolveListQuery(
      { page: query.page, limit: query.limit, until: query.until, sort: LIST_SORT_OF[sort] },
      ADMIN_USERS_SORT_SPEC,
      ctx,
    );

    return list
      ? {
          ...list,
          ...filtersOf(query),
          role: query.role,
          sortName: sort,
          vehicles: query.vehicle ?? null,
        }
      : z.NEVER;
  });

export type AdminUsersDto = z.infer<typeof adminUsersSchema>;

export const adminUserCountsSchema = z
  .strictObject(filterShape, { error: unknownParameterError })
  .transform(filtersOf);

export type AdminUserCountsDto = z.infer<typeof adminUserCountsSchema>;

export const userIdParamSchema = z.strictObject({
  userId: z.coerce
    .number({ error: MESSAGES.USER_ID_INVALID })
    .int({ error: MESSAGES.USER_ID_INVALID })
    .positive({ error: MESSAGES.USER_ID_INVALID })
    .max(DB_INTEGER_MAX, { error: MESSAGES.USER_ID_INVALID }),
});

export type UserIdParamDto = z.infer<typeof userIdParamSchema>;
