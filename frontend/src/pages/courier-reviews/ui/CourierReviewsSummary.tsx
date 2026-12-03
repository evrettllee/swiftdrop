import {
  formatBasedOnReviewCount,
  formatCourierRatingLabel,
  hasCourierRating,
} from '@/entities/courier';
import type { CourierRatingSummary } from '@/shared/api';
import { formatRating } from '@/shared/lib/format';
import { RATING_STAR_SIZE, StarRatingDisplay } from '@/shared/ui/rating';
import { COURIER_REVIEWS_TEXTS } from '../config/texts';

type CourierReviewsSummaryProps = {
  summary: CourierRatingSummary;
};

export function CourierReviewsSummary({ summary }: CourierReviewsSummaryProps) {
  if (!hasCourierRating(summary.ratingAverage, summary.ratingCount)) {
    return null;
  }

  return (
    <section
      aria-label={COURIER_REVIEWS_TEXTS.PAGE_TITLE}
      className="flex flex-col gap-4 rounded-xl bg-surface p-4 shadow-md lg:flex-row lg:items-center lg:justify-between lg:p-6 dark:border dark:border-border"
    >
      <div className="flex items-center gap-4">
        <span className="text-display-sm leading-none font-bold tabular-nums">
          {formatRating(summary.ratingAverage)}
        </span>
        <div className="flex flex-col gap-1">
          <StarRatingDisplay
            value={summary.ratingAverage}
            size={RATING_STAR_SIZE.MEDIUM}
            label={formatCourierRatingLabel(summary.ratingAverage, summary.ratingCount)}
          />
          <span className="text-small text-fg-secondary tabular-nums">
            {COURIER_REVIEWS_TEXTS.basedOn(formatBasedOnReviewCount(summary.ratingCount))}
          </span>
        </div>
      </div>
      <span className="text-caption text-fg-secondary">{COURIER_REVIEWS_TEXTS.PRIVACY_NOTE}</span>
    </section>
  );
}
