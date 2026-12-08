import { REVIEW_RATING_BOUNDS } from '@/shared/api';
import { joinClassNames } from '@/shared/lib/class-names';
import { RATING_STAR_SIZE } from './rating-constants';
import { StarGlyph } from './StarGlyph';

const STARS = Array.from(
  { length: REVIEW_RATING_BOUNDS.MAX - REVIEW_RATING_BOUNDS.MIN + 1 },
  (_, index) => REVIEW_RATING_BOUNDS.MIN + index,
);

type StarRatingDisplayProps = {
  value: number;
  size?: number;
  label?: string;
  className?: string;
};

export function StarRatingDisplay({
  value,
  size = RATING_STAR_SIZE.SMALL,
  label,
  className = '',
}: StarRatingDisplayProps) {
  return (
    <span
      role={label === undefined ? undefined : 'img'}
      aria-label={label}
      aria-hidden={label === undefined ? true : undefined}
      className={joinClassNames('inline-flex items-center gap-0.5', className)}
    >
      {STARS.map((star) => (
        <StarGlyph key={star} size={size} fillRatio={value - (star - 1)} />
      ))}
    </span>
  );
}
