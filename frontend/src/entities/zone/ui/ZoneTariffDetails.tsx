import { APP_CURRENCY, LIST_STATUS, type ListStatus, UI_TEXTS } from '@/shared/config';
import { formatMoney } from '@/shared/lib/format';
import type { TariffOption } from '@/shared/staff-api';
import { Button } from '@/shared/ui/button';
import { PriceRow } from '@/shared/ui/price-row';
import { TARIFF_DETAILS_TEXTS } from '../config/texts';

type ZoneTariffDetailsProps = {
  tariffs: readonly TariffOption[];
  status: ListStatus;
  selectedTariffId: number | null;
  isFallbackSelection?: boolean;
  onRetry?: () => void;
};

function renderUnavailable(status: ListStatus, isFallbackSelection: boolean, onRetry?: () => void) {
  if (status === LIST_STATUS.LOADING) {
    return (
      <p className="text-small text-pretty text-fg-secondary">{TARIFF_DETAILS_TEXTS.LOADING}</p>
    );
  }

  if (status === LIST_STATUS.ERROR) {
    return (
      <div className="flex flex-wrap items-center gap-2 text-small text-fg-secondary">
        <span>{TARIFF_DETAILS_TEXTS.FAILED}</span>
        {onRetry === undefined ? null : (
          <Button variant="secondary" size="compact" onClick={onRetry}>
            {UI_TEXTS.RETRY}
          </Button>
        )}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-1.5 text-small text-pretty text-fg-secondary">
      <p>{isFallbackSelection ? TARIFF_DETAILS_TEXTS.UNAVAILABLE : TARIFF_DETAILS_TEXTS.EMPTY}</p>
      {isFallbackSelection ? <p>{TARIFF_DETAILS_TEXTS.NOTE}</p> : null}
    </div>
  );
}

export function ZoneTariffDetails({
  tariffs,
  status,
  selectedTariffId,
  isFallbackSelection = false,
  onRetry,
}: ZoneTariffDetailsProps) {
  const selected =
    selectedTariffId === null
      ? null
      : (tariffs.find((item) => item.id === selectedTariffId) ?? null);

  if (selected === null) {
    return renderUnavailable(status, isFallbackSelection, onRetry);
  }

  const rows = [
    { label: TARIFF_DETAILS_TEXTS.PER_KM, value: formatMoney(selected.pricePerKm, APP_CURRENCY) },
    { label: TARIFF_DETAILS_TEXTS.PER_KG, value: formatMoney(selected.pricePerKg, APP_CURRENCY) },
    { label: TARIFF_DETAILS_TEXTS.MIN_PRICE, value: formatMoney(selected.minPrice, APP_CURRENCY) },
    {
      label: TARIFF_DETAILS_TEXTS.FRAGILE_FEE,
      value: formatMoney(selected.fragileFee, APP_CURRENCY),
    },
  ];

  return (
    <div className="flex flex-col gap-2">
      <dl className="flex flex-col gap-1 text-small">
        {rows.map((row) => (
          <PriceRow key={row.label} label={row.label} value={row.value} />
        ))}
      </dl>
      <p className="text-small text-pretty text-fg-secondary">{TARIFF_DETAILS_TEXTS.NOTE}</p>
    </div>
  );
}
