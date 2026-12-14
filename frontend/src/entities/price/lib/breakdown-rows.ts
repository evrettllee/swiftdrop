import { VEHICLE_TYPE_META } from '@/entities/courier/@x/price';
import type { PriceEstimate } from '@/shared/api';
import { formatFine, formatMoney } from '@/shared/lib/format';
import { PRICE_TEXTS } from '../config/texts';
import { formatCoefficient, formatDistanceKm } from './price';

export type PriceBreakdownRow = {
  label: string;
  value: string;
};

export function buildPriceBreakdownRows(estimate: PriceEstimate): PriceBreakdownRow[] {
  const { breakdown, currency } = estimate;
  const rows: PriceBreakdownRow[] = [
    {
      label: PRICE_TEXTS.distanceRow(formatDistanceKm(estimate.distanceKm)),
      value: formatMoney(breakdown.distanceAmount, currency),
    },
    {
      label: PRICE_TEXTS.weightRow(PRICE_TEXTS.weight(formatFine(breakdown.weightKg))),
      value: formatMoney(breakdown.weightAmount, currency),
    },
  ];

  if (breakdown.fragileAmount > 0) {
    rows.push({
      label: PRICE_TEXTS.FRAGILE,
      value: formatMoney(breakdown.fragileAmount, currency),
    });
  }

  if (breakdown.transportMultiplier > 1 && breakdown.transportAmount > 0) {
    rows.push({
      label: PRICE_TEXTS.vehicleRow(
        VEHICLE_TYPE_META[breakdown.vehicleType].label,
        formatCoefficient(breakdown.transportMultiplier),
      ),
      value: formatMoney(breakdown.transportAmount, currency),
    });
  }

  if (breakdown.minimumAdjustmentAmount > 0) {
    rows.push({
      label: PRICE_TEXTS.MINIMUM_ADJUSTMENT,
      value: formatMoney(breakdown.minimumAdjustmentAmount, currency),
    });
  }

  if (estimate.coefficient > 1 && breakdown.demandAmount > 0) {
    rows.push({
      label: PRICE_TEXTS.demandRow(formatCoefficient(estimate.coefficient)),
      value: formatMoney(breakdown.demandAmount, currency),
    });
  }

  return rows;
}
