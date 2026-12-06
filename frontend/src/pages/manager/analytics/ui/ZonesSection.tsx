import { useMemo, useState } from 'react';
import type { DeliveryZoneRow } from '@/shared/analytics-api';
import { LIST_COLLECTION, type ListPageSize } from '@/shared/config';
import { normalizePageNumber, totalPagesOf, usePageSizePreference } from '@/shared/lib/list-params';
import { PageSizeSelect, Pagination } from '@/shared/ui/pagination';
import { Skeleton } from '@/shared/ui/skeleton';
import { ZONE_TEXTS as TEXTS } from '../config/texts';
import { buildManagerZonesView, DEFAULT_ZONE_SORT, type ZoneSort } from '../lib/zones-view';
import { ZonesAnalyticsTable } from './ZonesAnalyticsTable';

const SKELETON_ROWS = 3;

function ZonesSkeleton() {
  return (
    <div className="flex flex-col gap-3" aria-hidden="true">
      {Array.from({ length: SKELETON_ROWS }, (_, index) => (
        <Skeleton key={index} className="h-14 w-full rounded-md" />
      ))}
    </div>
  );
}

type ZonesSectionProps = {
  zones: readonly DeliveryZoneRow[] | null;
};

export function ZonesSection({ zones }: ZonesSectionProps) {
  const [sort, setSort] = useState<ZoneSort>(DEFAULT_ZONE_SORT);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = usePageSizePreference(LIST_COLLECTION.MANAGER_ANALYTICS_ZONES);
  const rows = useMemo(
    () => (zones === null ? null : buildManagerZonesView(zones, sort)),
    [zones, sort],
  );
  const total = rows?.length ?? 0;
  const totalPages = totalPagesOf(total, pageSize);
  const currentPage = normalizePageNumber(page, total, pageSize);
  const pagedRows = useMemo(
    () => (rows === null ? null : rows.slice((currentPage - 1) * pageSize, currentPage * pageSize)),
    [rows, currentPage, pageSize],
  );
  const onPageSize = (nextSize: ListPageSize) => {
    setPageSize(nextSize);
    setPage(1);
  };

  return (
    <section aria-labelledby="analytics-zones" className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h2 id="analytics-zones" className="text-heading-sm font-semibold">
          {TEXTS.TITLE}
        </h2>
        <span className="text-caption text-fg-secondary">{TEXTS.SUBTITLE}</span>
      </div>
      {pagedRows === null ? (
        <ZonesSkeleton />
      ) : pagedRows.length === 0 ? (
        <div className="flex flex-col gap-4">
          <p className="rounded-lg bg-surface p-6 text-center text-fg-secondary shadow-md dark:border dark:border-border">
            {TEXTS.EMPTY}
          </p>
          <Pagination
            page={1}
            totalPages={1}
            total={0}
            pageSize={pageSize}
            onChange={setPage}
            start={<PageSizeSelect value={pageSize} onChange={onPageSize} />}
          />
        </div>
      ) : (
        <ZonesAnalyticsTable
          rows={pagedRows}
          total={total}
          page={currentPage}
          totalPages={totalPages}
          pageSize={pageSize}
          sort={sort}
          onPage={setPage}
          onPageSize={onPageSize}
          onSort={(nextSort: ZoneSort) => {
            setSort(nextSort);
            setPage(1);
          }}
        />
      )}
    </section>
  );
}
