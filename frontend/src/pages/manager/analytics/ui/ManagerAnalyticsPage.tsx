import { useState } from 'react';
import { AnalyticsExportButton, AnalyticsExportDialog } from '@/features/analytics-export';
import {
  ANALYTICS_COURIER_SORTS,
  ANALYTICS_EXPORT_ROLE,
  type AnalyticsCourierSort,
} from '@/shared/analytics-api';
import { DESKTOP_MEDIA_QUERY } from '@/shared/config';
import { useMediaQuery } from '@/shared/lib/dom';
import { APP_ROUTES } from '@/shared/routes';
import { Select } from '@/shared/ui/select';
import { TextLink } from '@/shared/ui/text-link';
import {
  COURIER_TEXTS,
  MANAGER_ANALYTICS_TEXTS as TEXTS,
  SORT_LABELS,
} from '../config/texts';
import { summaryLine } from '../lib/period';
import { useAnalyticsPage } from '../model/useAnalyticsPage';
import { AnalyticsCharts } from './AnalyticsCharts';
import { AnalyticsHeader } from './AnalyticsHeader';
import { CouriersView } from './CouriersView';
import { KpiGrid } from './KpiGrid';
import { LoadFailure } from './LoadFailure';
import { ZonesSection } from './ZonesSection';

function withSearch(path: string, search: string): string {
  return search === '' ? path : `${path}?${search}`;
}

const COURIER_SORT_OPTIONS: readonly { value: AnalyticsCourierSort; label: string }[] =
  ANALYTICS_COURIER_SORTS.map((sort) => ({ value: sort, label: SORT_LABELS[sort] }));

export function ManagerAnalyticsPage() {
  const isDesktop = useMediaQuery(DESKTOP_MEDIA_QUERY);
  const { period, summary, couriers, courierSort, setCourierSort } = useAnalyticsPage();
  const [isExportOpen, setIsExportOpen] = useState(false);
  const data = summary.data;
  const exportPeriod =
    data === null
      ? (period.request?.query ?? null)
      : { from: data.period.from, to: data.period.to };

  return (
    <div className="flex flex-col gap-6 lg:gap-8">
      <AnalyticsHeader
        title={TEXTS.TITLE}
        period={period}
        line={data === null ? null : summaryLine(data.period)}
        isLoading={summary.isLoading}
        action={
          <AnalyticsExportButton
            disabled={exportPeriod === null}
            onClick={() => setIsExportOpen(true)}
          />
        }
      />
      {summary.failure === null ? (
        <>
          <KpiGrid kpis={data?.kpis ?? null} />
          <AnalyticsCharts summary={data} isDesktop={isDesktop} />
          <ZonesSection zones={data?.zones ?? null} />
        </>
      ) : (
        <LoadFailure message={summary.failure} onRetry={summary.retry} />
      )}
      <section aria-labelledby="analytics-couriers" className="flex flex-col gap-4">
        <div className="flex items-center justify-between gap-4">
          <h2 id="analytics-couriers" className="text-heading-sm font-semibold">
            {TEXTS.COURIERS_TITLE}
          </h2>
          <TextLink
            variant="standalone"
            to={withSearch(APP_ROUTES.MANAGER_ANALYTICS_COURIERS, period.search)}
          >
            {TEXTS.ALL_COURIERS}
          </TextLink>
        </div>
        {!isDesktop && (couriers.data?.items.length ?? 0) > 1 ? (
          <Select
            label={COURIER_TEXTS.SORT}
            options={COURIER_SORT_OPTIONS}
            value={courierSort}
            onChange={setCourierSort}
          />
        ) : null}
        <CouriersView
          request={couriers}
          isDesktop={isDesktop}
          sort={courierSort}
          onSort={setCourierSort}
        />
      </section>
      <AnalyticsExportDialog
        role={ANALYTICS_EXPORT_ROLE.MANAGER}
        period={exportPeriod}
        isOpen={isExportOpen}
        onClose={() => setIsExportOpen(false)}
      />
    </div>
  );
}
