import { formatOrderNumber } from '@/entities/order';
import type { OrderReviewItem } from '@/shared/api';
import { formatShortDate } from '@/shared/lib/format';
import { RATING_STAR_SIZE, StarRatingDisplay } from '@/shared/ui/rating';
import { COURIER_REVIEWS_TEXTS } from '../config/texts';

type CourierReviewCardProps = {
  item: OrderReviewItem;
};

export function CourierReviewCard({ item }: CourierReviewCardProps) {
  return (
    <article className="flex min-w-0 flex-col gap-2 rounded-lg bg-surface p-4 shadow-md dark:border dark:border-border">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <span className="min-w-0 font-semibold tabular-nums">
          {COURIER_REVIEWS_TEXTS.orderTitle(formatOrderNumber(item.orderId))}
        </span>
        <span className="shrink-0 text-caption text-fg-secondary tabular-nums">
          {formatShortDate(item.createdAt)}
        </span>
      </div>
      <div>
        <StarRatingDisplay
          value={item.rating}
          size={RATING_STAR_SIZE.SMALL}
          label={COURIER_REVIEWS_TEXTS.ratingLabel(item.rating)}
        />
      </div>
      {item.comment === null ? (
        <p className="text-small text-fg-secondary">{COURIER_REVIEWS_TEXTS.NO_COMMENT}</p>
      ) : (
        <p className="whitespace-pre-wrap text-pretty wrap-anywhere">{item.comment}</p>
      )}
    </article>
  );
}
