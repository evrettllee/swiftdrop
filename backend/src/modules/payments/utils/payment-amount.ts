import {
  MINOR_UNITS_PER_MAJOR,
  MONEY_FRACTION_DIGITS,
  MONEY_PRECISION_DIGITS,
} from '@/common/constants/money.constants';

// US cents to charge for a price in BYN, the result is rounded up, so the shop never loses on rounding.
export function convertBynToUsdMinor(amountByn: number, bynPerUsd: number): number {
  const kopecks = Math.round(amountByn * MINOR_UNITS_PER_MAJOR);
  const cents = Number((kopecks / bynPerUsd).toPrecision(MONEY_PRECISION_DIGITS));

  return Math.ceil(cents);
}

// An amount in hundredths as a decimal string, the way numeric columns take it.
export function formatMinorAmount(minor: number): string {
  return (minor / MINOR_UNITS_PER_MAJOR).toFixed(MONEY_FRACTION_DIGITS);
}
