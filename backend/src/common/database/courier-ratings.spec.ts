import { drizzle } from 'drizzle-orm/node-postgres';
import { PgDialect } from 'drizzle-orm/pg-core';
import * as schema from '@/database/schema';
import {
  courierRatingsCteSql,
  EMPTY_COURIER_RATING,
  findCourierRatingSummaries,
  ratingAverageSql,
  ratingCountSql,
} from './courier-ratings';

describe('courierRatings', () => {
  it('should build rating average and count sql expressions with one decimal rounding', () => {
    const mockDb = drizzle.mock({ schema, casing: 'snake_case' });
    const avgQuery = mockDb
      .select({ avg: ratingAverageSql(), total: ratingCountSql() })
      .from(schema.reviews);

    const sqlText = avgQuery.toSQL().sql;

    expect(sqlText).toContain('round(avg("rating")::numeric, 1)::float8');
    expect(sqlText).toContain('count("review_id")::int');
  });

  it('should build grouped courier ratings cte sql', () => {
    const { sql: sqlText } = new PgDialect({ casing: 'snake_case' }).sqlToQuery(
      courierRatingsCteSql(),
    );

    expect(sqlText).toContain('group by 1');
    expect(sqlText).toContain('"reviews"."courier_id" as courier_id');
  });

  it('should return an empty map without querying when courier ids are empty', async () => {
    const mockDb = drizzle.mock({ schema, casing: 'snake_case' });
    const select = jest.spyOn(mockDb, 'select');

    const result = await findCourierRatingSummaries(mockDb, []);

    expect(result.size).toBe(0);
    expect(select).not.toHaveBeenCalled();
  });

  it('should expose zero-review defaults as null average and zero count', () => {
    expect(EMPTY_COURIER_RATING).toEqual({ ratingAverage: null, ratingCount: 0 });
  });
});
