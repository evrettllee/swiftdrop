import { z } from 'zod';
import { http } from '../http';

export const REVIEW_RATING_BOUNDS = {
  MIN: 1,
  MAX: 5,
} as const;

export const REVIEW_COMMENT_MAX_LENGTH = 500;
export const REVIEWS_PAGE_SIZE_DEFAULT = 20;

const reviewDateSchema = z.coerce.date();

export const REVIEWS_API_PATHS = {
  orderReview: (orderId: number): string => `/orders/${orderId}/review`,
  COURIER_ME_REVIEWS: '/couriers/me/reviews',
} as const;

const QUERY_PARAM = {
  LIMIT: 'limit',
  CURSOR: 'cursor',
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
  ratingCount: z.number().int().nonnegative(),
});

export type CourierRatingSummary = z.infer<typeof courierRatingSummarySchema>;

export const courierReviewsPageSchema = z.object({
  items: z.array(orderReviewItemSchema),
  nextCursor: z.string().nullable(),
  total: z.number().int().nonnegative().optional(),
  summary: courierRatingSummarySchema,
});

export type CourierReviewsPage = z.infer<typeof courierReviewsPageSchema>;

export type SubmitOrderReviewPayload = {
  rating: number;
  comment: string | null;
};

export type CourierReviewsQuery = {
  limit?: number;
  cursor?: string | null;
};

export async function submitOrderReview(
  orderId: number,
  payload: SubmitOrderReviewPayload,
): Promise<OrderReviewItem> {
  return orderReviewItemSchema.parse(
    await http.post(REVIEWS_API_PATHS.orderReview(orderId), payload),
  );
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
  const search = params.toString();
  const path =
    search === ''
      ? REVIEWS_API_PATHS.COURIER_ME_REVIEWS
      : `${REVIEWS_API_PATHS.COURIER_ME_REVIEWS}?${search}`;

  return courierReviewsPageSchema.parse(await http.get(path, { signal }));
}
