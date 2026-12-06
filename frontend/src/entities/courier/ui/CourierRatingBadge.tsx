import { formatRating } from '@/shared/lib/format';
import { RATING_STAR_SIZE, StarRatingDisplay } from '@/shared/ui/rating';
import {
  formatCourierRatingLabel,
  formatReviewCount,
  hasCourierRating,
} from '../lib/courier-rating';

type CourierRatingBadgeProps = {
  ratingAverage: number | null;
  ratingCount: number;
};

export function CourierRatingBadge({ ratingAverage, ratingCount }: CourierRatingBadgeProps) {
  if (!hasCourierRating(ratingAverage, ratingCount)) {
    return null;
  }

  return (
    <span className="inline-flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-small tabular-nums">
      <StarRatingDisplay
        value={ratingAverage}
        size={RATING_STAR_SIZE.SMALL}
        label={formatCourierRatingLabel(ratingAverage, ratingCount)}
      />
      <span className="inline-flex items-baseline gap-1 whitespace-nowrap">
        <span className="font-semibold text-fg">{formatRating(ratingAverage)}</span>
        <span className="text-fg-secondary">({formatReviewCount(ratingCount)})</span>
      </span>
    </span>
  );
}
