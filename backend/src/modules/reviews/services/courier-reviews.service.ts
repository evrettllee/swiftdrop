import { Inject, Injectable } from '@nestjs/common';
import { eq, max, type SQL } from 'drizzle-orm';
import { findCourierRatingSummary } from '@/common/database/courier-ratings';
import { type ListFetch, mapPageItems, paginate } from '@/common/database/paginate';
import type { CursorPage, ListPage } from '@/common/types/page.types';
import { DRIZZLE } from '@/database/database.constants';
import type { Database } from '@/database/database.module';
import { reviews } from '@/database/schema';
import type { ListCourierReviewsDto } from '../dto/list-courier-reviews.dto';
import type { CourierReviewsPage, OrderReviewItem } from '../types/reviews.types';
import { COURIER_REVIEWS_SORT } from '../utils/reviews-sort';

function asCursorPage<T>(page: ListPage<T>): CursorPage<T> {
  if ('page' in page) {
    throw new Error('The courier reviews list is cursor-paged only');
  }

  return page;
}

@Injectable()
export class CourierReviewsService {
  constructor(@Inject(DRIZZLE) private readonly db: Database) {}

  async list(courierProfileId: number, query: ListCourierReviewsDto): Promise<CourierReviewsPage> {
    const summary = await findCourierRatingSummary(this.db, courierProfileId);
    const page = await paginate(query, {
      whitelist: COURIER_REVIEWS_SORT.whitelist,
      idColumn: reviews.reviewId,
      where: eq(reviews.courierId, courierProfileId),
      fetch: (options) => this.fetch(options),
      count: () => Promise.resolve(summary.ratingCount),
      maxId: (condition) => this.maxId(condition),
      idOf: (row) => row.reviewId,
    });
    const mapped = asCursorPage(
      mapPageItems(page, ({ sortValue: _sortValue, ...row }): OrderReviewItem => ({
        reviewId: row.reviewId,
        orderId: row.orderId,
        rating: row.rating,
        comment: row.comment,
        createdAt: row.createdAt,
      })),
    );

    return { ...mapped, summary };
  }

  private fetch({ where, orderBy, limit, offset, sortValue }: ListFetch) {
    return this.db
      .select({
        reviewId: reviews.reviewId,
        orderId: reviews.orderId,
        rating: reviews.rating,
        comment: reviews.comment,
        createdAt: reviews.createdAt,
        sortValue,
      })
      .from(reviews)
      .where(where)
      .orderBy(...orderBy)
      .limit(limit)
      .offset(offset);
  }

  private async maxId(where: SQL | undefined): Promise<number | null> {
    const [row] = await this.db
      .select({ maxId: max(reviews.reviewId) })
      .from(reviews)
      .where(where);

    return row?.maxId ?? null;
  }
}
