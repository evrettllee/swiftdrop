import { memo, useMemo } from 'react';
import type { DeliveryAnalytics } from '@/shared/analytics-api';
import { HorizontalBars, LineChart } from '@/shared/ui/analytics';
import { Panel } from '@/shared/ui/panel';
import { DELIVERY_TEXTS } from '../config/tab-texts';
import { buildDeliveryTabView } from '../lib/delivery-view';
import { DeliveryZonesSection } from './DeliveryZonesSection';
import { KpiGrid } from './KpiGrid';

type DeliveryTabProps = {
  data: DeliveryAnalytics;
  isDesktop: boolean;
};

export const DeliveryTab = memo(function DeliveryTab({ data, isDesktop }: DeliveryTabProps) {
  const view = useMemo(() => buildDeliveryTabView(data), [data]);

  return (
    <div className="flex flex-col gap-6 lg:gap-8">
      <KpiGrid items={view.kpis} />
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Panel title={DELIVERY_TEXTS.ON_TIME_TITLE} description={DELIVERY_TEXTS.ON_TIME_SUBTITLE}>
          <LineChart
            items={view.onTimePoints}
            ariaLabel={DELIVERY_TEXTS.ON_TIME_TITLE}
            isDesktop={isDesktop}
            emptyText={DELIVERY_TEXTS.ON_TIME_EMPTY}
          />
        </Panel>
        <Panel title={DELIVERY_TEXTS.OFFERS_TITLE} description={view.offersSubtitle}>
          <HorizontalBars items={view.offers} trackSize="sm" />
          <div className="flex flex-col gap-2 border-t border-border pt-4">
            {view.offersSummary.map((row) => (
              <div key={row.key} className="flex items-baseline justify-between gap-4 text-small">
                <span className="text-fg-secondary">{row.label}</span>
                <span className="font-semibold text-fg tabular-nums">{row.value}</span>
              </div>
            ))}
          </div>
        </Panel>
      </div>
      <DeliveryZonesSection zones={data.zones} />
    </div>
  );
});
