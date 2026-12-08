import { drizzle } from 'drizzle-orm/node-postgres';
import type { Database } from '@/database/database.module';
import * as schema from '@/database/schema';
import { couriersListQueries } from './couriers-list-query';

const db = drizzle.mock({ schema, casing: 'snake_case' }) as unknown as Database;

function render(
  sortKey: 'status' | 'name' | 'vehicle' | 'rating' | 'activity',
  direction: 'asc' | 'desc',
) {
  const queries = couriersListQueries(db, {
    filters: { states: ['free'], vehicleTypes: ['car'], search: null },
    sort: { key: sortKey, direction },
    page: 2,
    limit: 50,
    until: 120,
  });

  return {
    items: queries.items.toSQL(),
    total: queries.total.toSQL(),
  };
}

describe('couriersListQueries', () => {
  it('should filter by state, snapshot until id, and paginate with limit and offset', () => {
    const { items, total } = render('name', 'asc');

    expect(items.sql).toContain('"courier_list" where ("state" in ($');
    expect(items.sql).toContain('"courier_list"."courier_profile_id" <= $');
    expect(items.sql).toContain('order by "courier_list"."last_name" asc');
    expect(items.sql).toMatch(/limit \$\d+ offset \$\d+$/);
    expect(items.params).toContain(50);
    expect(total.sql).toContain('"courier_list"."courier_profile_id" <= $');
  });

  it('should keep nulls last for vehicle, rating, and activity sorts', () => {
    expect(render('vehicle', 'asc').items.sql).toContain('asc nulls last');
    expect(render('rating', 'desc').items.sql).toContain('"rating_average" desc nulls last');
    expect(render('activity', 'desc').items.sql).toContain(
      '"courier_list"."location_updated_at" desc nulls last',
    );
  });
});
