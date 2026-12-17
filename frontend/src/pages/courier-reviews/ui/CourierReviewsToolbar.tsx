import { ArrowsDownUpIcon } from '@phosphor-icons/react';
import { type CourierReviewsSort, RATING_DISTRIBUTION_KEYS } from '@/shared/api';
import { COLOR_TRANSITION_CLASS, ICON_SIZE } from '@/shared/config';
import { joinClassNames } from '@/shared/lib/class-names';
import { StarGlyph } from '@/shared/ui/rating';
import { Select, SELECT_LABEL } from '@/shared/ui/select';
import {
  COURIER_REVIEWS_SORT_LABELS,
  COURIER_REVIEWS_SORTS,
  COURIER_REVIEWS_TEXTS,
} from '../config/texts';

const SORT_OPTIONS = COURIER_REVIEWS_SORTS.map((value) => ({
  value,
  label: COURIER_REVIEWS_SORT_LABELS[value],
}));

type CourierReviewsToolbarProps = {
  ratingFilter: number | null;
  sort: CourierReviewsSort;
  onRatingFilterChange: (rating: number | null) => void;
  onSortChange: (sort: CourierReviewsSort) => void;
};

export function CourierReviewsToolbar({
  ratingFilter,
  sort,
  onRatingFilterChange,
  onSortChange,
}: CourierReviewsToolbarProps) {
  return (
    <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
      <div
        role="group"
        aria-label={COURIER_REVIEWS_TEXTS.FILTER_GROUP_LABEL}
        className="flex flex-wrap items-center gap-2"
      >
        <button
          type="button"
          aria-pressed={ratingFilter === null}
          onClick={() => onRatingFilterChange(null)}
          className={joinClassNames(
            'inline-flex min-h-11 min-w-11 items-center justify-center rounded-md border px-3 text-small whitespace-nowrap',
            COLOR_TRANSITION_CLASS,
            ratingFilter === null
              ? 'border-accent bg-selected font-semibold text-accent'
              : 'border-border bg-surface text-fg hover:bg-surface-muted',
          )}
        >
          {COURIER_REVIEWS_TEXTS.FILTER_ALL}
        </button>
        {RATING_DISTRIBUTION_KEYS.map((key) => {
          const stars = Number(key);
          const isActive = ratingFilter === stars;

          return (
            <button
              key={key}
              type="button"
              aria-pressed={isActive}
              onClick={() => onRatingFilterChange(isActive ? null : stars)}
              className={joinClassNames(
                'inline-flex min-h-11 min-w-11 items-center justify-center gap-1 rounded-md border px-3 text-small tabular-nums',
                COLOR_TRANSITION_CLASS,
                isActive
                  ? 'border-accent bg-selected font-semibold text-accent'
                  : 'border-border bg-surface text-fg hover:bg-surface-muted',
              )}
            >
              <span>{stars}</span>
              <StarGlyph size={ICON_SIZE.SMALL} fillRatio={1} />
            </button>
          );
        })}
      </div>
      <Select<CourierReviewsSort>
        label={COURIER_REVIEWS_TEXTS.SORT_LABEL}
        labelMode={SELECT_LABEL.HIDDEN}
        icon={ArrowsDownUpIcon}
        options={SORT_OPTIONS}
        value={sort}
        onChange={onSortChange}
        className="min-w-0 lg:shrink-0"
        selectClassName="truncate lg:w-auto lg:field-sizing-content"
      />
    </div>
  );
}
