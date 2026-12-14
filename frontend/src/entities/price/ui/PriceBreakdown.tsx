import { CaretDownIcon } from '@phosphor-icons/react';
import { useId, useState } from 'react';
import type { PriceEstimate } from '@/shared/api';
import { ICON_SIZE, ICON_WEIGHT, ID_PART } from '@/shared/config';
import { PriceRow } from '@/shared/ui/price-row';
import { PRICE_TEXTS } from '../config/texts';
import { buildPriceBreakdownRows } from '../lib/breakdown-rows';

type PriceBreakdownProps = {
  estimate: PriceEstimate;
  isOpen?: boolean;
  onToggle?: () => void;
};

export function PriceBreakdown({
  estimate,
  isOpen: controlledOpen,
  onToggle,
}: PriceBreakdownProps) {
  const [internalOpen, setInternalOpen] = useState(false);
  const id = useId();
  const buttonId = `${id}-${ID_PART.BUTTON}`;
  const panelId = `${id}-${ID_PART.PANEL}`;
  const isOpen = controlledOpen ?? internalOpen;
  const rows = buildPriceBreakdownRows(estimate);

  function handleToggle(): void {
    if (onToggle === undefined) {
      setInternalOpen((current) => !current);
      return;
    }

    onToggle();
  }

  return (
    <div className="border-t border-border/70 pt-1">
      <button
        type="button"
        id={buttonId}
        aria-expanded={isOpen}
        aria-controls={panelId}
        onClick={handleToggle}
        className="flex min-h-11 w-full cursor-pointer items-center justify-between gap-3 rounded-sm py-2 text-start text-small font-medium text-accent hover:text-accent/80 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
      >
        <span>{PRICE_TEXTS.BREAKDOWN_TOGGLE}</span>
        <CaretDownIcon
          size={ICON_SIZE.SMALL}
          weight={ICON_WEIGHT}
          aria-hidden="true"
          className={`shrink-0 transition-transform duration-150 ease-out motion-reduce:transition-none ${
            isOpen ? 'rotate-180' : ''
          }`}
        />
      </button>
      <div id={panelId} role="region" aria-labelledby={buttonId} hidden={!isOpen} className="pb-1">
        <dl className="flex flex-col gap-1.5 text-small">
          {rows.map((row) => (
            <PriceRow key={row.label} label={row.label} value={row.value} />
          ))}
        </dl>
        <p className="mt-2 text-small text-pretty text-fg-secondary">
          {PRICE_TEXTS.BREAKDOWN_NOTE}
        </p>
      </div>
    </div>
  );
}
