import { useMemo } from 'react';
import type { AnalyticsPeriodQuery } from '@/shared/analytics-api';
import { LIST_STATUS } from '@/shared/config';
import { LoadFailure } from '@/shared/ui/analytics';
import { PageSizeSelect, Pagination } from '@/shared/ui/pagination';
import { Skeleton } from '@/shared/ui/skeleton';
import { SERVICE_TEXTS } from '../config/service-tab-texts';
import { buildRecentFailureRows } from '../lib/service-view';
import { useServiceFailures } from '../model/useServiceFailures';
import { RecentFailuresTable } from './RecentFailuresTable';

const SKELETON_ROWS = 4;

export function RecentFailuresSection({ period }: { period: AnalyticsPeriodQuery }) {
  const failures = useServiceFailures(period);
  const rows = useMemo(() => buildRecentFailureRows(failures.items), [failures.items]);
  const isInitialLoading = failures.status === LIST_STATUS.LOADING && !failures.hasData;
  const isErrorWithoutData = failures.status === LIST_STATUS.ERROR && !failures.hasData;
  const isBusy = failures.status === LIST_STATUS.LOADING && failures.hasData;

  return (
    <section aria-labelledby="admin-analytics-recent" className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h2 id="admin-analytics-recent" className="text-heading-sm font-semibold">
          {SERVICE_TEXTS.RECENT_TITLE}
        </h2>
        <span className="text-caption text-fg-secondary">{SERVICE_TEXTS.RECENT_SUBTITLE}</span>
      </div>
      {isInitialLoading ? (
        <div className="flex flex-col gap-3" aria-hidden="true">
          {Array.from({ length: SKELETON_ROWS }, (_, index) => (
            <Skeleton key={index} className="h-14 w-full rounded-md" />
          ))}
        </div>
      ) : (isErrorWithoutData || rows.length === 0) && failures.error !== null ? (
        <LoadFailure message={failures.error} onRetry={failures.retry} />
      ) : rows.length === 0 ? (
        <div className="flex flex-col gap-4">
          <p className="text-small text-fg-secondary">{SERVICE_TEXTS.RECENT_EMPTY}</p>
          <Pagination
            page={1}
            totalPages={1}
            total={0}
            pageSize={failures.pageSize}
            onChange={failures.setPage}
            start={<PageSizeSelect value={failures.pageSize} onChange={failures.setPageSize} />}
          />
        </div>
      ) : (
        <div aria-busy={isBusy}>
          {failures.error === null ? null : (
            <div className="mb-3">
              <LoadFailure message={failures.error} onRetry={failures.retry} />
            </div>
          )}
          <RecentFailuresTable
            rows={rows}
            total={failures.total}
            page={failures.page}
            totalPages={failures.totalPages}
            pageSize={failures.pageSize}
            sort={failures.sort}
            onPage={failures.setPage}
            onPageSize={failures.setPageSize}
            onSort={failures.setSort}
          />
        </div>
      )}
    </section>
  );
}
