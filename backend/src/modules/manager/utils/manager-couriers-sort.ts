import { asc, desc, type SQL, sql } from 'drizzle-orm';
import { SORT_DIRECTION, SORT_VALUE_KIND } from '@/common/constants/list.constants';
import type { ListSort, SortSpec } from '@/common/database/list-sort';
import { VEHICLE_TYPE_VALUES } from '@/common/enums/vehicle-type.enum';
import { courierProfiles } from '@/database/schema';
import { sqlIntegerLiteral, sqlLiteral } from '@/database/sql-literal';
import {
  COURIER_MAP_STATE,
  MANAGER_COURIER_SORT_KEY,
  type ManagerCourierSortKey,
} from '../constants/manager-couriers-map.constants';

const STATE_SORT_ORDER = [
  COURIER_MAP_STATE.ON_ORDER,
  COURIER_MAP_STATE.OFFER,
  COURIER_MAP_STATE.NO_SIGNAL,
  COURIER_MAP_STATE.FREE,
] as const;

export const MANAGER_COURIERS_SORT_SPEC: SortSpec<ManagerCourierSortKey> = {
  whitelist: {
    [MANAGER_COURIER_SORT_KEY.STATUS]: {
      column: courierProfiles.courierProfileId,
      kind: SORT_VALUE_KIND.INTEGER,
    },
    [MANAGER_COURIER_SORT_KEY.NAME]: {
      column: courierProfiles.courierProfileId,
      kind: SORT_VALUE_KIND.INTEGER,
    },
    [MANAGER_COURIER_SORT_KEY.PHONE]: {
      column: courierProfiles.courierProfileId,
      kind: SORT_VALUE_KIND.INTEGER,
    },
    [MANAGER_COURIER_SORT_KEY.VEHICLE]: {
      column: courierProfiles.courierProfileId,
      kind: SORT_VALUE_KIND.INTEGER,
    },
    [MANAGER_COURIER_SORT_KEY.RATING]: {
      column: courierProfiles.courierProfileId,
      kind: SORT_VALUE_KIND.INTEGER,
    },
    [MANAGER_COURIER_SORT_KEY.ACTIVE_ORDER]: {
      column: courierProfiles.courierProfileId,
      kind: SORT_VALUE_KIND.INTEGER,
    },
    [MANAGER_COURIER_SORT_KEY.ACTIVITY]: {
      column: courierProfiles.courierProfileId,
      kind: SORT_VALUE_KIND.INTEGER,
    },
  },
  idColumn: courierProfiles.courierProfileId,
  defaultSort: { key: MANAGER_COURIER_SORT_KEY.STATUS, direction: SORT_DIRECTION.ASC },
};

function caseRankSql<T extends string>(column: unknown, ordered: readonly T[]): SQL {
  const branches = ordered.map(
    (value, index) => sql`when ${column} = ${sqlLiteral(value)} then ${sqlIntegerLiteral(index)}`,
  );

  return sql`case ${sql.join(branches, sql` `)} end`;
}

export function managerCourierOrderBy(
  columns: {
    courierId: Parameters<typeof asc>[0];
    firstName: Parameters<typeof asc>[0];
    lastName: Parameters<typeof asc>[0];
    phone: Parameters<typeof asc>[0];
    vehicleType: Parameters<typeof asc>[0];
    state: Parameters<typeof asc>[0];
    ratingAverage: Parameters<typeof asc>[0];
    ratingCount: Parameters<typeof asc>[0];
    activeOrderId: Parameters<typeof asc>[0];
    positionAt: Parameters<typeof asc>[0];
  },
  sort: ListSort<ManagerCourierSortKey>,
): SQL[] {
  const isAsc = sort.direction === SORT_DIRECTION.ASC;
  const dir = sql.raw(isAsc ? 'asc' : 'desc');
  const order = isAsc ? asc : desc;
  const byName: SQL[] = [asc(columns.lastName), asc(columns.firstName), asc(columns.courierId)];

  switch (sort.key) {
    case MANAGER_COURIER_SORT_KEY.NAME:
      return [order(columns.lastName), order(columns.firstName), order(columns.courierId)];
    case MANAGER_COURIER_SORT_KEY.PHONE:
      return [sql`nullif(${columns.phone}, '') ${dir} nulls last`, ...byName];
    case MANAGER_COURIER_SORT_KEY.VEHICLE:
      return [
        sql`${caseRankSql(columns.vehicleType, VEHICLE_TYPE_VALUES)} ${dir} nulls last`,
        ...byName,
      ];
    case MANAGER_COURIER_SORT_KEY.RATING:
      return [
        sql`${columns.ratingAverage} ${dir} nulls last`,
        order(columns.ratingCount),
        ...byName,
      ];
    case MANAGER_COURIER_SORT_KEY.ACTIVE_ORDER:
      return [sql`${columns.activeOrderId} ${dir} nulls last`, ...byName];
    case MANAGER_COURIER_SORT_KEY.ACTIVITY:
      return [sql`${columns.positionAt} ${dir} nulls last`, order(columns.courierId)];
    case MANAGER_COURIER_SORT_KEY.STATUS:
    default:
      return [sql`${caseRankSql(columns.state, STATE_SORT_ORDER)} ${dir}`, ...byName];
  }
}
