import { eq, inArray, sql, type SQL } from 'drizzle-orm';
import type { Database, Transaction } from '@/database/database.module';
import { reviews } from '@/database/schema';
import { sqlIntegerLiteral } from '@/database/sql-literal';

export const RATING_ROUND_DECIMALS = 1;
export const RATING_DISTRIBUTION_KEYS = ['5', '4', '3', '2', '1'] as const;

export type RatingLevelKey = (typeof RATING_DISTRIBUTION_KEYS)[number];
export type CourierRatingDistribution = Record<RatingLevelKey, number>;

export type CourierRatingSummary = {
  ratingAverage: number | null;
  ratingCount: number;
};

export const EMPTY_COURIER_RATING: CourierRatingSummary = {
  ratingAverage: null,
  ratingCount: 0,
};

export function createEmptyRatingDistribution(): CourierRatingDistribution {
  return { '5': 0, '4': 0, '3': 0, '2': 0, '1': 0 };
}

export function ratingAverageSql(): SQL<number | null> {
  return sql<
    number | null
  >`round(avg(${reviews.rating})::numeric, ${sqlIntegerLiteral(RATING_ROUND_DECIMALS)})::float8`;
}

export function ratingCountSql(): SQL<number> {
  return sql<number>`count(${reviews.reviewId})::int`;
}

export function courierRatingsCteSql(): SQL {
  return sql`select ${reviews.courierId} as courier_id,
      ${ratingAverageSql()} as rating_average,
      ${ratingCountSql()} as rating_count
    from ${reviews}
    group by 1`;
}

export async function findCourierRatingSummary(
  executor: Database | Transaction,
  courierProfileId: number,
): Promise<CourierRatingSummary> {
  const [row] = await executor
    .select({
      ratingAverage: ratingAverageSql(),
      ratingCount: ratingCountSql(),
    })
    .from(reviews)
    .where(eq(reviews.courierId, courierProfileId));

  return row
    ? { ratingAverage: row.ratingAverage ?? null, ratingCount: row.ratingCount }
    : EMPTY_COURIER_RATING;
}

export async function findCourierRatingSummaries(
  executor: Database | Transaction,
  courierProfileIds: readonly number[],
): Promise<Map<number, CourierRatingSummary>> {
  const uniqueIds = [...new Set(courierProfileIds)];

  if (uniqueIds.length === 0) {
    return new Map();
  }

  const rows = await executor
    .select({
      courierId: reviews.courierId,
      ratingAverage: ratingAverageSql(),
      ratingCount: ratingCountSql(),
    })
    .from(reviews)
    .where(inArray(reviews.courierId, uniqueIds))
    .groupBy(reviews.courierId);

  return new Map(
    rows.map((row) => [
      row.courierId,
      { ratingAverage: row.ratingAverage ?? null, ratingCount: row.ratingCount },
    ]),
  );
}

export async function findCourierRatingDistribution(
  executor: Database | Transaction,
  courierProfileId: number,
): Promise<CourierRatingDistribution> {
  const distribution = createEmptyRatingDistribution();
  const rows = await executor
    .select({
      rating: reviews.rating,
      count: ratingCountSql(),
    })
    .from(reviews)
    .where(eq(reviews.courierId, courierProfileId))
    .groupBy(reviews.rating);

  for (const row of rows) {
    const key = String(row.rating) as RatingLevelKey;
    if (key in distribution) {
      distribution[key] = row.count;
    }
  }

  return distribution;
}
