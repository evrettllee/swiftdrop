import { ArrowRightIcon } from '@phosphor-icons/react';
import { type ReactNode, useId, useState } from 'react';
import { ESTIMATE_STATUS, ESTIMATE_TEXTS, type EstimateView } from '@/features/estimate-price';
import {
  formatCoefficient,
  formatDistanceKm,
  PRICE_TEXTS,
  PriceBreakdown,
  PriceTotal,
} from '@/entities/price';
import type { PriceEstimate } from '@/shared/api';
import { ICON_SIZE, ICON_WEIGHT, SIDE_COLUMN_CLASS } from '@/shared/config';
import { formatMoney } from '@/shared/lib/format';
import { Button } from '@/shared/ui/button';
import { Divider } from '@/shared/ui/divider';
import { InlineAlert } from '@/shared/ui/inline-alert';
import { BlockLoader } from '@/shared/ui/page-loader';
import { PriceRow } from '@/shared/ui/price-row';
import { CHECKOUT_TEXTS } from '../config/texts';

function ReadyRows({
  estimate,
  isBreakdownOpen,
  onToggleBreakdown,
}: {
  estimate: PriceEstimate;
  isBreakdownOpen: boolean;
  onToggleBreakdown: () => void;
}) {
  return (
    <>
      <dl className="flex flex-col gap-2 text-small">
        <PriceRow label={PRICE_TEXTS.DISTANCE} value={formatDistanceKm(estimate.distanceKm)} />
        <PriceRow
          label={PRICE_TEXTS.TRAVEL_TIME}
          value={PRICE_TEXTS.travelTime(estimate.estimatedMinutes)}
        />
      </dl>
      {estimate.breakdown.demandAmount > 0 ? (
        <InlineAlert
          variant="warning"
          title={CHECKOUT_TEXTS.demandTitle(formatCoefficient(estimate.coefficient))}
        >
          {CHECKOUT_TEXTS.DEMAND_TEXT}
        </InlineAlert>
      ) : null}
      <Divider />
      <PriceTotal value={formatMoney(estimate.price, estimate.currency)} />
      <PriceBreakdown estimate={estimate} isOpen={isBreakdownOpen} onToggle={onToggleBreakdown} />
    </>
  );
}

type CheckoutSummaryProps = {
  estimate: EstimateView;
  formError: string | null;
  isSubmitting: boolean;
  formId: string;
};

export function CheckoutSummary({
  estimate,
  formError,
  isSubmitting,
  formId,
}: CheckoutSummaryProps) {
  const headingId = useId();
  const [isBreakdownOpen, setIsBreakdownOpen] = useState(false);
  let body: ReactNode = (
    <p className="text-small text-fg-secondary">{ESTIMATE_TEXTS.NEEDS_ADDRESSES}</p>
  );

  if (estimate.status === ESTIMATE_STATUS.READY) {
    body = (
      <ReadyRows
        estimate={estimate.estimate}
        isBreakdownOpen={isBreakdownOpen}
        onToggleBreakdown={() => setIsBreakdownOpen((current) => !current)}
      />
    );
  } else if (estimate.status === ESTIMATE_STATUS.ERROR) {
    body = <InlineAlert variant="error">{estimate.message}</InlineAlert>;
  } else if (estimate.status === ESTIMATE_STATUS.LOADING) {
    body = <BlockLoader text={ESTIMATE_TEXTS.LOADING} className="text-small text-fg-secondary" />;
  } else if (estimate.status === ESTIMATE_STATUS.NEEDS_PACKAGE) {
    body = <p className="text-small text-fg-secondary">{ESTIMATE_TEXTS.NEEDS_PACKAGE}</p>;
  }

  return (
    <aside
      aria-labelledby={headingId}
      className={`${SIDE_COLUMN_CLASS} flex flex-col gap-4 rounded-xl bg-surface p-4 shadow-md lg:sticky lg:top-12 lg:max-h-[calc(100dvh-4rem)] lg:overflow-y-auto lg:p-6 dark:border dark:border-border`}
    >
      <h2 id={headingId} className="text-heading-sm font-semibold text-balance">
        {CHECKOUT_TEXTS.SECTION_SUMMARY}
      </h2>
      <div aria-live="polite" className="flex flex-col gap-4">
        {body}
      </div>
      {formError === null ? null : <InlineAlert variant="error">{formError}</InlineAlert>}
      <Button type="submit" form={formId} fullWidth loading={isSubmitting}>
        {CHECKOUT_TEXTS.SUBMIT}
        <ArrowRightIcon size={ICON_SIZE.MEDIUM} weight={ICON_WEIGHT} aria-hidden="true" />
      </Button>
    </aside>
  );
}
