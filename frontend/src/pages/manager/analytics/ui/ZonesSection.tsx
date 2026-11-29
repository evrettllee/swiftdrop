import { useMemo, useState } from 'react';
import type { DeliveryZoneRow } from '@/shared/analytics-api';
import { Skeleton } from '@/shared/ui/skeleton';
import {
  HEADER_SORT_DIRECTION,
  headerSortState,
  nextHeaderSort,
  TABLE_ALIGN,
  Table,
  TableCell,
  TableHeaderCell,
  TableRow,
} from '@/shared/ui/table';
import { ZONE_TEXTS as TEXTS } from '../config/texts';
import {
  buildManagerZonesView,
  DEFAULT_ZONE_SORT,
  ZONE_SORT_KEY,
  type ZoneSort,
  type ZoneSortKey,
} from '../lib/zones-view';

const SKELETON_ROWS = 3;

const NUMERIC_COLUMNS: readonly { key: Exclude<ZoneSortKey, 'name'>; label: string }[] = [
  { key: ZONE_SORT_KEY.ORDERS, label: TEXTS.COL_ORDERS },
  { key: ZONE_SORT_KEY.ON_TIME, label: TEXTS.COL_ON_TIME },
  { key: ZONE_SORT_KEY.AVG_TIME, label: TEXTS.COL_AVG_TIME },
  { key: ZONE_SORT_KEY.MANUAL, label: TEXTS.COL_MANUAL },
  { key: ZONE_SORT_KEY.REVENUE, label: TEXTS.COL_REVENUE },
];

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
  const rows = useMemo(
    () => (zones === null ? null : buildManagerZonesView(zones, sort)),
    [zones, sort],
  );

  return (
    <section aria-labelledby="analytics-zones" className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h2 id="analytics-zones" className="text-heading-sm font-semibold">
          {TEXTS.TITLE}
        </h2>
        <span className="text-caption text-fg-secondary">{TEXTS.SUBTITLE}</span>
      </div>
      {rows === null ? (
        <ZonesSkeleton />
      ) : rows.length === 0 ? (
        <p className="rounded-lg bg-surface p-6 text-center text-fg-secondary shadow-md dark:border dark:border-border">
          {TEXTS.EMPTY}
        </p>
      ) : (
        <Table label={TEXTS.TITLE}>
          <thead>
            <TableRow>
              <TableHeaderCell
                sort={headerSortState(sort, ZONE_SORT_KEY.NAME)}
                onSort={() =>
                  setSort(nextHeaderSort(sort, ZONE_SORT_KEY.NAME, HEADER_SORT_DIRECTION.ASC))
                }
              >
                {TEXTS.COL_ZONE}
              </TableHeaderCell>
              {NUMERIC_COLUMNS.map((column) => (
                <TableHeaderCell
                  key={column.key}
                  align={TABLE_ALIGN.END}
                  sort={headerSortState(sort, column.key)}
                  onSort={() =>
                    setSort(nextHeaderSort(sort, column.key, HEADER_SORT_DIRECTION.DESC))
                  }
                >
                  {column.label}
                </TableHeaderCell>
              ))}
            </TableRow>
          </thead>
          <tbody>
            {rows.map((zone) => (
              <TableRow key={zone.key}>
                <TableCell className="font-semibold">{zone.name}</TableCell>
                <TableCell align={TABLE_ALIGN.END} className="font-semibold tabular-nums">
                  {zone.orders}
                </TableCell>
                <TableCell align={TABLE_ALIGN.END} className="tabular-nums">
                  {zone.onTime}
                </TableCell>
                <TableCell align={TABLE_ALIGN.END} className="tabular-nums">
                  {zone.avgTime}
                </TableCell>
                <TableCell align={TABLE_ALIGN.END} className="tabular-nums">
                  {zone.manual}
                </TableCell>
                <TableCell align={TABLE_ALIGN.END} className="tabular-nums">
                  {zone.revenue}
                </TableCell>
              </TableRow>
            ))}
          </tbody>
        </Table>
      )}
    </section>
  );
}
