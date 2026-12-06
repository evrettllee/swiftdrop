import { Inject, Injectable } from '@nestjs/common';
import { DRIZZLE } from '@/database/database.constants';
import type { Database } from '@/database/database.module';
import type { ManagerCouriersDto } from '../dto/manager-couriers.dto';
import { toCourierMapItem } from '../mappers/courier-map.mapper';
import type { ManagerCouriersPage } from '../types/manager-couriers-map.types';
import { couriersListQueries } from '../utils/couriers-list-query';

@Injectable()
export class ManagerCouriersListService {
  constructor(@Inject(DRIZZLE) private readonly db: Database) {}

  async find({ pagination, sort, filters }: ManagerCouriersDto): Promise<ManagerCouriersPage> {
    const initial = couriersListQueries(this.db, {
      filters,
      sort,
      page: pagination.page,
      limit: pagination.limit,
      until: pagination.until,
    });
    const until = pagination.until ?? (await initial.maxId)[0]?.maxId ?? null;
    const queries =
      until === pagination.until
        ? initial
        : couriersListQueries(this.db, {
            filters,
            sort,
            page: pagination.page,
            limit: pagination.limit,
            until,
          });
    const [rows, totals] = await Promise.all([queries.items, queries.total]);

    return {
      items: rows.map((row) =>
        toCourierMapItem(row, {
          ratingAverage: row.ratingAverage ?? null,
          ratingCount: row.ratingCount,
        }),
      ),
      total: totals[0]?.total ?? 0,
      page: pagination.page,
      limit: pagination.limit,
      until,
    };
  }
}
