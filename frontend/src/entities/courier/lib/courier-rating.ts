import { formatCount, formatRating, type PluralForms, pluralize } from '@/shared/lib/format';

export const REVIEW_COUNT_FORMS: PluralForms = {
  one: 'отзыв',
  few: 'отзыва',
  many: 'отзывов',
};

const REVIEW_COUNT_GENITIVE_FORMS: PluralForms = {
  one: 'отзыва',
  few: 'отзывов',
  many: 'отзывов',
};

const MAX_STARS = 5;

export function hasCourierRating(
  ratingAverage: number | null,
  ratingCount: number,
): ratingAverage is number {
  return ratingAverage !== null && ratingCount > 0;
}

export function formatReviewCount(count: number): string {
  return `${formatCount(count)} ${pluralize(count, REVIEW_COUNT_FORMS)}`;
}

export function formatBasedOnReviewCount(count: number): string {
  return `${formatCount(count)} ${pluralize(count, REVIEW_COUNT_GENITIVE_FORMS)}`;
}

export function formatCourierRatingLabel(ratingAverage: number, ratingCount: number): string {
  return `Рейтинг ${formatRating(ratingAverage)} из ${MAX_STARS}, ${formatReviewCount(ratingCount)}`;
}
