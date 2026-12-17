import { asc, desc, type SQL, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { SORT_DIRECTION, SORT_VALUE_KIND } from '@/common/constants/list.constants';
import type { ListSort, SortSpec } from '@/common/database/list-sort';
import { ORDER_STATUS } from '@/common/enums/order-status.enum';
import { orders, users } from '@/database/schema';
import { sqlIntegerLiteral, sqlLiteral } from '@/database/sql-literal';
import { aliasOrderAddresses } from '@/modules/orders/utils/order-address-columns';
import { MANAGER_SORT_KEY } from '../constants/manager-orders.constants';

export type ManagerSortKey = (typeof MANAGER_SORT_KEY)[keyof typeof MANAGER_SORT_KEY];

const CLIENT_ALIAS = 'client_user';
const COURIER_ALIAS = 'courier_user';

const ORDER_STATUS_SORT_ORDER = [
  ORDER_STATUS.AWAITING_CONFIRMATION,
  ORDER_STATUS.AWAITING_MANUAL_ASSIGNMENT,
  ORDER_STATUS.PENDING,
  ORDER_STATUS.CONFIRMED,
  ORDER_STATUS.COURIER_ASSIGNED,
  ORDER_STATUS.PICKED_UP,
  ORDER_STATUS.IN_TRANSIT,
  ORDER_STATUS.DELIVERED,
  ORDER_STATUS.CANCELLED,
  ORDER_STATUS.REJECTED,
] as const;

const KEYSET_ORDER_SORT_KEYS = new Set<ManagerSortKey>([
  MANAGER_SORT_KEY.CREATED_AT,
  MANAGER_SORT_KEY.PRICE,
  MANAGER_SORT_KEY.STATUS_CHANGED_AT,
]);

export function createManagerOrderAliases() {
  const { pickup, delivery } = aliasOrderAddresses();

  return {
    client: alias(users, CLIENT_ALIAS),
    courierUser: alias(users, COURIER_ALIAS),
    pickup,
    delivery,
  };
}

export type ManagerOrderSortAliases = ReturnType<typeof createManagerOrderAliases>;

export const MANAGER_ORDERS_SORT: SortSpec<ManagerSortKey> = {
  whitelist: {
    [MANAGER_SORT_KEY.CREATED_AT]: { column: orders.createdAt, kind: SORT_VALUE_KIND.TIMESTAMP },
    [MANAGER_SORT_KEY.PRICE]: { column: orders.price, kind: SORT_VALUE_KIND.DECIMAL },
    [MANAGER_SORT_KEY.STATUS_CHANGED_AT]: {
      column: orders.statusChangedAt,
      kind: SORT_VALUE_KIND.TIMESTAMP,
    },
    [MANAGER_SORT_KEY.CLIENT]: { column: orders.orderId, kind: SORT_VALUE_KIND.INTEGER },
    [MANAGER_SORT_KEY.ROUTE]: { column: orders.orderId, kind: SORT_VALUE_KIND.INTEGER },
    [MANAGER_SORT_KEY.COURIER]: { column: orders.orderId, kind: SORT_VALUE_KIND.INTEGER },
    [MANAGER_SORT_KEY.STATUS]: { column: orders.orderId, kind: SORT_VALUE_KIND.INTEGER },
  },
  idColumn: orders.orderId,
  defaultSort: { key: MANAGER_SORT_KEY.CREATED_AT, direction: SORT_DIRECTION.DESC },
};

export function isKeysetManagerOrderSort(key: ManagerSortKey): boolean {
  return KEYSET_ORDER_SORT_KEYS.has(key);
}

export function needsManagerOrderSortJoins(key: ManagerSortKey): boolean {
  return !isKeysetManagerOrderSort(key) && key !== MANAGER_SORT_KEY.STATUS;
}

function orderStatusRankSql(): SQL {
  const branches = ORDER_STATUS_SORT_ORDER.map(
    (status, index) =>
      sql`when ${orders.status} = ${sqlLiteral(status)} then ${sqlIntegerLiteral(index)}`,
  );

  return sql`case ${sql.join(branches, sql` `)} end`;
}

export function managerOrderCustomOrderBy(
  sort: ListSort<ManagerSortKey>,
  aliases: ManagerOrderSortAliases,
): SQL[] | undefined {
  const isAsc = sort.direction === SORT_DIRECTION.ASC;
  const order = isAsc ? asc : desc;
  const dir = sql.raw(isAsc ? SORT_DIRECTION.ASC : SORT_DIRECTION.DESC);

  switch (sort.key) {
    case MANAGER_SORT_KEY.CLIENT:
      return [
        order(sql`lower(${aliases.client.firstName})`),
        order(sql`lower(${aliases.client.lastName})`),
        order(orders.orderId),
      ];
    case MANAGER_SORT_KEY.ROUTE:
      return [
        order(sql`lower(${aliases.pickup.street})`),
        order(sql`lower(${aliases.pickup.house})`),
        order(sql`lower(${aliases.delivery.street})`),
        order(sql`lower(${aliases.delivery.house})`),
        order(orders.orderId),
      ];
    case MANAGER_SORT_KEY.COURIER:
      return [
        sql`case when ${orders.courierId} is null then 1 else 0 end asc`,
        order(sql`lower(coalesce(${aliases.courierUser.firstName}, ''))`),
        order(sql`lower(coalesce(${aliases.courierUser.lastName}, ''))`),
        order(orders.orderId),
      ];
    case MANAGER_SORT_KEY.STATUS:
      return [sql`${orderStatusRankSql()} ${dir}`, order(orders.orderId)];
    default:
      return undefined;
  }
}
