import { type KeyboardEvent, useRef, useState } from 'react';
import { REVIEW_RATING_BOUNDS } from '@/shared/api';
import { joinClassNames } from '@/shared/lib/class-names';
import { RATING_STAR_SIZE } from './rating-constants';
import { StarGlyph } from './StarGlyph';

const STARS = Array.from(
  { length: REVIEW_RATING_BOUNDS.MAX - REVIEW_RATING_BOUNDS.MIN + 1 },
  (_, index) => REVIEW_RATING_BOUNDS.MIN + index,
);

const STEP = 1;
const MIN_RATING = REVIEW_RATING_BOUNDS.MIN;
const MAX_RATING = REVIEW_RATING_BOUNDS.MAX;
const NO_HOVER = 0;

type StarRatingInputProps = {
  value: number | null;
  label: string;
  optionLabel: (rating: number) => string;
  describedBy?: string;
  disabled?: boolean;
  onChange: (rating: number) => void;
};

function resolveNextRating(current: number, key: string): number | null {
  switch (key) {
    case 'ArrowRight':
    case 'ArrowUp':
      return Math.min(MAX_RATING, current + STEP);
    case 'ArrowLeft':
    case 'ArrowDown':
      return Math.max(MIN_RATING, current - STEP);
    case 'Home':
      return MIN_RATING;
    case 'End':
      return MAX_RATING;
    default:
      return null;
  }
}

export function StarRatingInput({
  value,
  label,
  optionLabel,
  describedBy,
  disabled = false,
  onChange,
}: StarRatingInputProps) {
  const [hovered, setHovered] = useState(NO_HOVER);
  const buttonRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const activeRating = value ?? MIN_RATING;

  function handleKeyDown(star: number, event: KeyboardEvent<HTMLButtonElement>): void {
    const next = resolveNextRating(value ?? star, event.key);
    if (next === null || disabled) {
      return;
    }

    event.preventDefault();
    onChange(next);
    buttonRefs.current[next - MIN_RATING]?.focus();
  }

  return (
    <div
      role="radiogroup"
      aria-label={label}
      aria-describedby={describedBy}
      onMouseLeave={() => setHovered(NO_HOVER)}
      className="flex flex-wrap items-center gap-1"
    >
      {STARS.map((star, index) => {
        const isChecked = value === star;
        const isSelected = value !== null && star <= value;
        const isHoverActive = hovered > NO_HOVER;
        const isHoveredRange = isHoverActive && star <= hovered;
        const isFilled = isSelected || isHoveredRange;
        const isHoverTarget = isHoverActive && star === hovered;
        const isHoverPreview = isHoveredRange && !isSelected;
        const isFadedSelection = isHoverActive && isSelected && star > hovered;

        return (
          <button
            key={star}
            ref={(element) => {
              buttonRefs.current[index] = element;
            }}
            type="button"
            role="radio"
            aria-checked={isChecked}
            aria-label={optionLabel(star)}
            tabIndex={star === activeRating ? 0 : -1}
            disabled={disabled}
            onMouseEnter={() => {
              if (!disabled) {
                setHovered(star);
              }
            }}
            onFocus={() => setHovered(NO_HOVER)}
            onClick={() => onChange(star)}
            onKeyDown={(event) => handleKeyDown(star, event)}
            className={joinClassNames(
              'inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-md',
              'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent',
              'disabled:cursor-not-allowed disabled:opacity-60',
            )}
          >
            <span
              className={joinClassNames(
                'inline-flex items-center justify-center transition-[transform,opacity] duration-150 ease-out motion-reduce:transition-none',
                isHoverTarget ? 'scale-110' : '',
                isHoverPreview ? 'opacity-75' : '',
                isFadedSelection ? 'opacity-40' : '',
              )}
            >
              <StarGlyph size={RATING_STAR_SIZE.LARGE} fillRatio={isFilled ? 1 : 0} />
            </span>
          </button>
        );
      })}
    </div>
  );
}
