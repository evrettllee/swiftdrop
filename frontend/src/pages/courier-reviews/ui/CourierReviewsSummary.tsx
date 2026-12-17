import {
  formatBasedOnReviewCount,
  formatCourierRatingLabel,
  hasCourierRating,
} from '@/entities/courier';
import {
  type CourierRatingDistribution,
  type CourierRatingSummary,
  RATING_DISTRIBUTION_KEYS,
} from '@/shared/api';
import { COLOR_TRANSITION_CLASS, ICON_SIZE } from '@/shared/config';
import { joinClassNames } from '@/shared/lib/class-names';
import { formatCount, formatRating } from '@/shared/lib/format';
import { RATING_STAR_SIZE, StarGlyph, StarRatingDisplay } from '@/shared/ui/rating';
import { COURIER_REVIEWS_TEXTS } from '../config/texts';

const PERCENT_MAX = 100;
const MIN_COUNT_COLUMN_CHARS = 3;

function buildDistribution(distribution: CourierRatingDistribution, ratingCount: number) {
  const rows = RATING_DISTRIBUTION_KEYS.map((key) => {
    const stars = Number(key);
    const count = distribution[key];

    return {
      key,
      stars,
      count,
      formattedCount: formatCount(count),
      percent: Math.round((count / ratingCount) * PERCENT_MAX),
    };
  });
  const countColumnChars = Math.max(
    MIN_COUNT_COLUMN_CHARS,
    ...rows.map((row) => row.formattedCount.length),
  );

  return { rows, countColumnChars };
}

type CourierReviewsSummaryProps = {
  summary: CourierRatingSummary;
  distribution: CourierRatingDistribution;
  selectedRating: number | null;
  onSelectRating: (rating: number | null) => void;
};

export function CourierReviewsSummary({
  summary,
  distribution,
  selectedRating,
  onSelectRating,
}: CourierReviewsSummaryProps) {
  if (!hasCourierRating(summary.ratingAverage, summary.ratingCount)) {
    return null;
  }

  const { rows, countColumnChars } = buildDistribution(distribution, summary.ratingCount);

  return (
    <section
      aria-label={COURIER_REVIEWS_TEXTS.PAGE_TITLE}
      className="flex flex-col gap-5 rounded-xl bg-surface p-4 shadow-md lg:p-6 dark:border dark:border-border"
    >
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-4">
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
      </div>
      <div
        aria-label={COURIER_REVIEWS_TEXTS.DISTRIBUTION_LABEL}
        className="flex flex-col gap-1 border-t border-border pt-4"
      >
        {rows.map((row) => {
          const isSelected = selectedRating === row.stars;

          return (
            <button
              key={row.key}
              type="button"
              aria-pressed={isSelected}
              aria-label={COURIER_REVIEWS_TEXTS.distributionFilterLabel(row.stars, row.count)}
              onClick={() => onSelectRating(isSelected ? null : row.stars)}
              className={joinClassNames(
                'flex min-h-11 items-center gap-3 rounded-md px-2 py-1.5 text-left text-small',
                COLOR_TRANSITION_CLASS,
                isSelected ? 'bg-selected' : 'hover:bg-surface-muted',
              )}
            >
              <span className="inline-flex w-8 shrink-0 items-center justify-end gap-1 font-medium tabular-nums">
                <span>{row.stars}</span>
                <StarGlyph size={ICON_SIZE.SMALL} fillRatio={1} />
              </span>
              <span className="h-2 min-w-0 flex-1 overflow-hidden rounded-full bg-field">
                <span
                  className="block h-full rounded-full bg-star"
                  style={{ width: `${row.percent}%` }}
                />
              </span>
              <span
                className="min-w-8 shrink-0 text-end whitespace-nowrap text-fg-secondary tabular-nums"
                style={{ minWidth: `${countColumnChars}ch` }}
              >
                {row.formattedCount}
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
