import { and, count, eq, inArray, lte, max, sql } from 'drizzle-orm';
import { LIST_FIRST_PAGE } from '@/common/constants/list.constants';
import { courierActiveOrder } from '@/common/database/courier-active-order';
import { ratingAverageSql, ratingCountSql } from '@/common/database/courier-ratings';
import type { ListSort } from '@/common/database/list-sort';
import type { Database } from '@/database/database.module';
import { courierProfiles, orders, reviews, userAvatars, users, vehicles } from '@/database/schema';
import type { ManagerCourierSortKey } from '../constants/manager-couriers-map.constants';
import {
  courierBaseColumns,
  courierBaseWhere,
  type CouriersMapFilters,
  openOfferOrderId,
} from './couriers-map-query';
import { managerCourierOrderBy } from './manager-couriers-sort';

function courierListSubquery(db: Database, filters: CouriersMapFilters) {
  const offerOrderId = openOfferOrderId(db);
  const ratings = db
    .select({
      courierId: reviews.courierId,
      ratingAverage: ratingAverageSql().as('rating_average'),
      ratingCount: ratingCountSql().as('rating_count'),
    })
    .from(reviews)
    .groupBy(reviews.courierId)
    .as('ratings');

  return db
    .select({
      ...courierBaseColumns(offerOrderId),
      ratingAverage: ratings.ratingAverage,
      ratingCount: sql<number>`coalesce(${ratings.ratingCount}, 0)::int`.as('rating_count'),
    })
    .from(courierProfiles)
    .innerJoin(users, eq(users.userId, courierProfiles.userId))
    .leftJoin(vehicles, eq(vehicles.courierProfileId, courierProfiles.courierProfileId))
    .leftJoin(orders, courierActiveOrder(courierProfiles.courierProfileId))
    .leftJoin(userAvatars, eq(userAvatars.userId, users.userId))
    .leftJoin(ratings, eq(ratings.courierId, courierProfiles.courierProfileId))
    .where(courierBaseWhere(filters))
    .as('courier_list');
}

export type CouriersListQueryArgs = {
  filters: CouriersMapFilters;
  sort: ListSort<ManagerCourierSortKey>;
  page: number;
  limit: number;
  until: number | null;
};

export function couriersListQueries(db: Database, query: CouriersListQueryArgs) {
  const rows = courierListSubquery(db, query.filters);
  const stateWhere =
    query.filters.states === null ? undefined : inArray(rows.state, query.filters.states);
  const snapshotWhere =
    query.until === null ? stateWhere : and(stateWhere, lte(rows.courierId, query.until));
  const offset = (query.page - LIST_FIRST_PAGE) * query.limit;

  return {
    maxId: db
      .select({ maxId: max(rows.courierId) })
      .from(rows)
      .where(stateWhere),
    items: db
      .select()
      .from(rows)
      .where(snapshotWhere)
      .orderBy(...managerCourierOrderBy(rows, query.sort))
      .limit(query.limit)
      .offset(offset),
    total: db.select({ total: count() }).from(rows).where(snapshotWhere),
  };
}
