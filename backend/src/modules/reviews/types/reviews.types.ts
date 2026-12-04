import type {
  CourierRatingDistribution,
  CourierRatingSummary,
} from '@/common/database/courier-ratings';
import type { CursorPage } from '@/common/types/page.types';

export type OrderReviewItem = {
  reviewId: number;
  orderId: number;
  rating: number;
  comment: string | null;
  createdAt: Date;
};

export type CourierReviewsPage = CursorPage<OrderReviewItem> & {
  summary: CourierRatingSummary;
  distribution: CourierRatingDistribution;
};
