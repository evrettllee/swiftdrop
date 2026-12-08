import { and, asc, desc, eq, type SQL, sql } from 'drizzle-orm';
import { SORT_DIRECTION, SORT_VALUE_KIND } from '@/common/constants/list.constants';
import type { SortSpec } from '@/common/database/list-sort';
import { ORDER_STATUS } from '@/common/enums/order-status.enum';
import { ROLE } from '@/common/enums/role.enum';
import { VEHICLE_TYPE_VALUES } from '@/common/enums/vehicle-type.enum';
import { courierProfiles, orders, roles, users, vehicles } from '@/database/schema';
import { sqlIntegerLiteral, sqlLiteral } from '@/database/sql-literal';
import { INVITABLE_ROLES } from '@/modules/auth/constants/mail.constants';
import { ADMIN_USER_SORT, ADMIN_USER_SORT_KEY } from '../constants/admin-users.constants';
import type { AdminUserSort, ManagedRole } from '../types/admin-users.types';

type AdminUsersSortKey = (typeof ADMIN_USER_SORT_KEY)[keyof typeof ADMIN_USER_SORT_KEY];

const USER_STATUS_RANK = {
  ACTIVE: 0,
  INVITED: 1,
  BLOCKED: 2,
  DELETED: 3,
} as const;

export const ADMIN_USERS_SORT_SPEC: SortSpec<AdminUsersSortKey> = {
  whitelist: {
    [ADMIN_USER_SORT_KEY.CREATED_AT]: { column: users.createdAt, kind: SORT_VALUE_KIND.TIMESTAMP },
    [ADMIN_USER_SORT_KEY.NAME]: { column: users.userId, kind: SORT_VALUE_KIND.INTEGER },
    [ADMIN_USER_SORT_KEY.PHONE]: { column: users.userId, kind: SORT_VALUE_KIND.INTEGER },
    [ADMIN_USER_SORT_KEY.VEHICLE]: { column: users.userId, kind: SORT_VALUE_KIND.INTEGER },
    [ADMIN_USER_SORT_KEY.ORDERS]: { column: users.userId, kind: SORT_VALUE_KIND.INTEGER },
    [ADMIN_USER_SORT_KEY.STATUS]: { column: users.userId, kind: SORT_VALUE_KIND.INTEGER },
  },
  idColumn: users.userId,
  defaultSort: { key: ADMIN_USER_SORT_KEY.CREATED_AT, direction: SORT_DIRECTION.DESC },
};

function caseRankSql<T extends string>(column: SQL, ordered: readonly T[]): SQL {
  const branches = ordered.map(
    (value, index) => sql`when ${column} = ${sqlLiteral(value)} then ${sqlIntegerLiteral(index)}`,
  );

  return sql`case ${sql.join(branches, sql` `)} end`;
}

function userStatusRankSql(): SQL {
  const invitableList = sql.join(
    INVITABLE_ROLES.map((role) => sqlLiteral(role)),
    sql`, `,
  );

  return sql`case
    when ${users.deletedAt} is not null then ${USER_STATUS_RANK.DELETED}
    when ${users.isBlocked} then ${USER_STATUS_RANK.BLOCKED}
    when ${roles.name} in (${invitableList})
      and ${users.passwordHash} is null
      and ${users.lastLoginAt} is null
      then ${USER_STATUS_RANK.INVITED}
    else ${USER_STATUS_RANK.ACTIVE}
  end`;
}

function ordersCountExpression(role: ManagedRole): SQL {
  if (role === ROLE.CLIENT) {
    return sql`(select count(*)::int from ${orders} where ${eq(orders.clientId, users.userId)})`;
  }

  if (role === ROLE.COURIER) {
    return sql`(
      select count(*)::int from ${orders}
      inner join ${courierProfiles} on ${eq(courierProfiles.courierProfileId, orders.courierId)}
      where ${and(eq(courierProfiles.userId, users.userId), eq(orders.status, ORDER_STATUS.DELIVERED))}
    )`;
  }

  return sql`0`;
}

function vehicleTypeExpression(): SQL {
  return sql`(
    select ${vehicles.type} from ${courierProfiles}
    inner join ${vehicles} on ${eq(vehicles.courierProfileId, courierProfiles.courierProfileId)}
    where ${eq(courierProfiles.userId, users.userId)}
    limit 1
  )`;
}

export function adminUsersOrderBy(sortName: AdminUserSort, role: ManagedRole): SQL[] | undefined {
  const byNameAsc: SQL[] = [asc(users.lastName), asc(users.firstName), asc(users.userId)];

  switch (sortName) {
    case ADMIN_USER_SORT.NAME:
      return byNameAsc;
    case ADMIN_USER_SORT.NAME_DESC:
      return [desc(users.lastName), desc(users.firstName), desc(users.userId)];
    case ADMIN_USER_SORT.PHONE:
      return [sql`nullif(${users.phone}, '') asc nulls last`, ...byNameAsc];
    case ADMIN_USER_SORT.PHONE_DESC:
      return [sql`nullif(${users.phone}, '') desc nulls last`, asc(users.userId)];
    case ADMIN_USER_SORT.VEHICLE:
      return [
        sql`${caseRankSql(vehicleTypeExpression(), VEHICLE_TYPE_VALUES)} asc nulls last`,
        ...byNameAsc,
      ];
    case ADMIN_USER_SORT.VEHICLE_DESC:
      return [
        sql`${caseRankSql(vehicleTypeExpression(), VEHICLE_TYPE_VALUES)} desc nulls last`,
        ...byNameAsc,
      ];
    case ADMIN_USER_SORT.ORDERS:
      return [sql`${ordersCountExpression(role)} asc`, ...byNameAsc];
    case ADMIN_USER_SORT.ORDERS_DESC:
      return [sql`${ordersCountExpression(role)} desc`, ...byNameAsc];
    case ADMIN_USER_SORT.STATUS:
      return [sql`${userStatusRankSql()} asc`, ...byNameAsc];
    case ADMIN_USER_SORT.STATUS_DESC:
      return [sql`${userStatusRankSql()} desc`, ...byNameAsc];
    default:
      return undefined;
  }
}
