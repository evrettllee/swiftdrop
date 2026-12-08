import { CheckIcon, WarningIcon } from '@phosphor-icons/react';
import { memo, useMemo } from 'react';
import type { ServiceAnalytics } from '@/shared/analytics-api';
import { ICON_SIZE, ICON_WEIGHT } from '@/shared/config';
import { VerticalBarChart } from '@/shared/ui/analytics';
import { Panel } from '@/shared/ui/panel';
import { SERVICE_TEXTS } from '../config/service-tab-texts';
import { buildServiceTabView, type ExternalServiceRowView } from '../lib/service-view';
import { KpiGrid } from './KpiGrid';
import { RecentFailuresSection } from './RecentFailuresSection';

function ExternalServicesPanel({ services }: { services: readonly ExternalServiceRowView[] }) {
  return (
    <Panel title={SERVICE_TEXTS.SERVICES_TITLE} description={SERVICE_TEXTS.SERVICES_SUBTITLE}>
      <div className="flex flex-col">
        {services.map((service) => (
          <div
            key={service.key}
            className="flex items-center justify-between gap-4 border-b border-border py-3 first:pt-0 last:border-b-0 last:pb-0"
          >
            <div className="flex min-w-0 flex-col">
              <span className="text-body text-fg">{service.label}</span>
              <span className="text-small text-fg-secondary">{service.subtitle}</span>
            </div>
            <span className="inline-flex shrink-0 items-center gap-2 text-small whitespace-nowrap text-fg">
              {service.failures === 0 ? (
                <CheckIcon
                  size={ICON_SIZE.SMALL}
                  weight={ICON_WEIGHT}
                  aria-hidden="true"
                  className="text-success"
                />
              ) : (
                <WarningIcon
                  size={ICON_SIZE.SMALL}
                  weight={ICON_WEIGHT}
                  aria-hidden="true"
                  className="text-warning"
                />
              )}
              <span>{service.statusText}</span>
            </span>
          </div>
        ))}
      </div>
    </Panel>
  );
}

type ServiceTabProps = {
  data: ServiceAnalytics;
  isDesktop: boolean;
};

export const ServiceTab = memo(function ServiceTab({ data, isDesktop }: ServiceTabProps) {
  const view = useMemo(() => buildServiceTabView(data), [data]);

  return (
    <div className="flex flex-col gap-6 lg:gap-8">
      <KpiGrid items={view.kpis} />
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Panel title={SERVICE_TEXTS.ERRORS_TITLE} description={SERVICE_TEXTS.ERRORS_SUBTITLE}>
          <VerticalBarChart
            items={view.errorsBars}
            ariaLabel={SERVICE_TEXTS.ERRORS_TITLE}
            isDesktop={isDesktop}
          />
        </Panel>
        <ExternalServicesPanel services={view.services} />
      </div>
      <RecentFailuresSection period={data.period} />
    </div>
  );
});
