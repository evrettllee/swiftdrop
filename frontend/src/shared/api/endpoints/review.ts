import { z } from 'zod';
import { http } from '../http';

export const REVIEW_RATING_BOUNDS = {
  MIN: 1,
  MAX: 5,
} as const;

export const REVIEW_COMMENT_MAX_LENGTH = 500;
export const REVIEWS_PAGE_SIZE_DEFAULT = 20;
export const REVIEW_EDIT_WINDOW_HOURS = 24;

export const RATING_DISTRIBUTION_KEYS = ['5', '4', '3', '2', '1'] as const;
export type RatingLevelKey = (typeof RATING_DISTRIBUTION_KEYS)[number];

export const COURIER_REVIEWS_SORT = {
  NEWEST: 'createdAt:desc',
  OLDEST: 'createdAt:asc',
  RATING_HIGH: 'rating:desc',
  RATING_LOW: 'rating:asc',
} as const;

export type CourierReviewsSort = (typeof COURIER_REVIEWS_SORT)[keyof typeof COURIER_REVIEWS_SORT];

const reviewDateSchema = z.coerce.date();
const countSchema = z.number().int().nonnegative();

export const REVIEWS_API_PATHS = {
  orderReview: (orderId: number): string => `/orders/${orderId}/review`,
  COURIER_ME_REVIEWS: '/couriers/me/reviews',
} as const;

const QUERY_PARAM = {
  LIMIT: 'limit',
  CURSOR: 'cursor',
  RATING: 'rating',
  SORT: 'sort',
} as const;

export const orderReviewSummarySchema = z.object({
  reviewId: z.number(),
  rating: z.number().int().min(REVIEW_RATING_BOUNDS.MIN).max(REVIEW_RATING_BOUNDS.MAX),
  comment: z.string().nullable(),
  createdAt: reviewDateSchema,
});

export type OrderReviewSummary = z.infer<typeof orderReviewSummarySchema>;

export const orderReviewItemSchema = orderReviewSummarySchema.extend({
  orderId: z.number(),
});

export type OrderReviewItem = z.infer<typeof orderReviewItemSchema>;

export const courierRatingSummarySchema = z.object({
  ratingAverage: z.number().nullable(),
  ratingCount: countSchema,
});

export type CourierRatingSummary = z.infer<typeof courierRatingSummarySchema>;

export const courierRatingDistributionSchema = z.object({
  '5': countSchema,
  '4': countSchema,
  '3': countSchema,
  '2': countSchema,
  '1': countSchema,
});

export type CourierRatingDistribution = z.infer<typeof courierRatingDistributionSchema>;

export const courierReviewsPageSchema = z.object({
  items: z.array(orderReviewItemSchema),
  nextCursor: z.string().nullable(),
  total: countSchema.optional(),
  summary: courierRatingSummarySchema,
  distribution: courierRatingDistributionSchema,
});

export type CourierReviewsPage = z.infer<typeof courierReviewsPageSchema>;

export type SubmitOrderReviewPayload = {
  rating: number;
  comment: string | null;
};

export type CourierReviewsQuery = {
  limit?: number;
  cursor?: string | null;
  rating?: number | null;
  sort?: CourierReviewsSort | null;
};

export async function submitOrderReview(
  orderId: number,
  payload: SubmitOrderReviewPayload,
): Promise<OrderReviewItem> {
  return orderReviewItemSchema.parse(
    await http.post(REVIEWS_API_PATHS.orderReview(orderId), payload),
  );
}

export async function updateOrderReview(
  orderId: number,
  payload: SubmitOrderReviewPayload,
): Promise<OrderReviewItem> {
  return orderReviewItemSchema.parse(
    await http.patch(REVIEWS_API_PATHS.orderReview(orderId), payload),
  );
}

export async function deleteOrderReview(orderId: number): Promise<void> {
  await http.delete(REVIEWS_API_PATHS.orderReview(orderId));
}

export async function getCourierReviews(
  query: CourierReviewsQuery = {},
  signal?: AbortSignal,
): Promise<CourierReviewsPage> {
  const params = new URLSearchParams();
  if (query.limit !== undefined) {
    params.set(QUERY_PARAM.LIMIT, String(query.limit));
  }
  if (query.cursor !== undefined && query.cursor !== null) {
    params.set(QUERY_PARAM.CURSOR, query.cursor);
  }
  if (query.rating !== undefined && query.rating !== null) {
    params.set(QUERY_PARAM.RATING, String(query.rating));
  }
  if (query.sort !== undefined && query.sort !== null) {
    params.set(QUERY_PARAM.SORT, query.sort);
  }
  const search = params.toString();
  const path =
    search === ''
      ? REVIEWS_API_PATHS.COURIER_ME_REVIEWS
      : `${REVIEWS_API_PATHS.COURIER_ME_REVIEWS}?${search}`;

  return courierReviewsPageSchema.parse(await http.get(path, { signal }));
}
