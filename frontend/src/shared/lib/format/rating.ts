import { APP_LOCALE } from '@/shared/config';

export const RATING_FRACTION_DIGITS = 1;

const ratingFormat = new Intl.NumberFormat(APP_LOCALE, {
  minimumFractionDigits: RATING_FRACTION_DIGITS,
  maximumFractionDigits: RATING_FRACTION_DIGITS,
});

export function formatRating(rating: number): string {
  return ratingFormat.format(rating);
}
