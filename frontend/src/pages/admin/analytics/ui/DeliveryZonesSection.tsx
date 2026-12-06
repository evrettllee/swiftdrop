import { useMemo, useState } from 'react';
import {
  DEFAULT_DELIVERY_ZONE_SORT,
  type DeliveryZoneRow,
  type DeliveryZoneSort,
} from '@/shared/analytics-api';
import { LIST_COLLECTION, type ListPageSize } from '@/shared/config';
import { normalizePageNumber, totalPagesOf, usePageSizePreference } from '@/shared/lib/list-params';
import { PageSizeSelect, Pagination } from '@/shared/ui/pagination';
import { DELIVERY_TEXTS } from '../config/tab-texts';
import { buildZonesView } from '../lib/delivery-zones-view';
import { DeliveryZonesTable } from './DeliveryZonesTable';

export function DeliveryZonesSection({ zones }: { zones: readonly DeliveryZoneRow[] }) {
  const [sort, setSort] = useState<DeliveryZoneSort>(DEFAULT_DELIVERY_ZONE_SORT);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = usePageSizePreference(LIST_COLLECTION.ADMIN_ANALYTICS_ZONES);
  const ordered = useMemo(() => buildZonesView(zones, sort), [zones, sort]);
  const totalPages = totalPagesOf(ordered.length, pageSize);
  const currentPage = normalizePageNumber(page, ordered.length, pageSize);
  const paged = useMemo(
    () => ordered.slice((currentPage - 1) * pageSize, currentPage * pageSize),
    [ordered, currentPage, pageSize],
  );
  const onPageSize = (next: ListPageSize) => {
    setPageSize(next);
    setPage(1);
  };

  return (
    <section aria-labelledby="admin-analytics-zones" className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h2 id="admin-analytics-zones" className="text-heading-sm font-semibold">
          {DELIVERY_TEXTS.ZONES_TITLE}
        </h2>
        <span className="text-caption text-fg-secondary">{DELIVERY_TEXTS.ZONES_SUBTITLE}</span>
      </div>
      {ordered.length === 0 ? (
        <div className="flex flex-col gap-4">
          <p className="text-small text-fg-secondary">{DELIVERY_TEXTS.ZONES_EMPTY}</p>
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
        <DeliveryZonesTable
          paged={paged}
          total={ordered.length}
          page={currentPage}
          totalPages={totalPages}
          pageSize={pageSize}
          sort={sort}
          onPage={setPage}
          onPageSize={onPageSize}
          onSort={(next) => {
            setSort(next);
            setPage(1);
          }}
        />
      )}
    </section>
  );
}
