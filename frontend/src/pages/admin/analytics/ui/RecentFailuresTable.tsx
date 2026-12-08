import { WarningIcon } from '@phosphor-icons/react';
import { SERVICE_FAILURE_SORT_KEY, type ServiceFailureSort } from '@/shared/analytics-api';
import { ICON_SIZE, ICON_WEIGHT, type ListPageSize } from '@/shared/config';
import { PageSizeSelect, Pagination } from '@/shared/ui/pagination';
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
import { SERVICE_TEXTS } from '../config/service-tab-texts';
import type { RecentFailureRowView } from '../lib/service-view';

type RecentFailuresTableProps = {
  rows: readonly RecentFailureRowView[];
  total: number;
  page: number;
  totalPages: number;
  pageSize: ListPageSize;
  sort: ServiceFailureSort;
  onPage: (page: number) => void;
  onPageSize: (size: ListPageSize) => void;
  onSort: (sort: ServiceFailureSort) => void;
};

function RecentFailuresHead({
  sort,
  onSort,
}: {
  sort: ServiceFailureSort;
  onSort: (sort: ServiceFailureSort) => void;
}) {
  return (
    <thead>
      <TableRow>
        <TableHeaderCell
          sort={headerSortState(sort, SERVICE_FAILURE_SORT_KEY.LAST_AT)}
          onSort={() =>
            onSort(
              nextHeaderSort(sort, SERVICE_FAILURE_SORT_KEY.LAST_AT, HEADER_SORT_DIRECTION.DESC),
            )
          }
        >
          {SERVICE_TEXTS.COL_TIME}
        </TableHeaderCell>
        <TableHeaderCell
          sort={headerSortState(sort, SERVICE_FAILURE_SORT_KEY.SERVICE)}
          onSort={() =>
            onSort(
              nextHeaderSort(sort, SERVICE_FAILURE_SORT_KEY.SERVICE, HEADER_SORT_DIRECTION.ASC),
            )
          }
        >
          {SERVICE_TEXTS.COL_SERVICE}
        </TableHeaderCell>
        <TableHeaderCell
          sort={headerSortState(sort, SERVICE_FAILURE_SORT_KEY.CODE)}
          onSort={() =>
            onSort(nextHeaderSort(sort, SERVICE_FAILURE_SORT_KEY.CODE, HEADER_SORT_DIRECTION.ASC))
          }
        >
          {SERVICE_TEXTS.COL_REASON}
        </TableHeaderCell>
        <TableHeaderCell
          align={TABLE_ALIGN.END}
          sort={headerSortState(sort, SERVICE_FAILURE_SORT_KEY.REPEATS)}
          onSort={() =>
            onSort(
              nextHeaderSort(sort, SERVICE_FAILURE_SORT_KEY.REPEATS, HEADER_SORT_DIRECTION.DESC),
            )
          }
        >
          {SERVICE_TEXTS.COL_REPEATS}
        </TableHeaderCell>
      </TableRow>
    </thead>
  );
}

export function RecentFailuresTable({
  rows,
  total,
  page,
  totalPages,
  pageSize,
  sort,
  onPage,
  onPageSize,
  onSort,
}: RecentFailuresTableProps) {
  return (
    <Table
      label={SERVICE_TEXTS.RECENT_TITLE}
      footer={
        <Pagination
          page={page}
          totalPages={totalPages}
          total={total}
          pageSize={pageSize}
          onChange={onPage}
          start={<PageSizeSelect value={pageSize} onChange={onPageSize} />}
        />
      }
    >
      <RecentFailuresHead sort={sort} onSort={onSort} />
      <tbody>
        {rows.map((row) => (
          <TableRow key={row.key}>
            <TableCell className="whitespace-nowrap text-fg-secondary tabular-nums">
              {row.time}
            </TableCell>
            <TableCell>
              <span className="inline-flex items-center gap-2 whitespace-nowrap">
                <WarningIcon
                  size={ICON_SIZE.SMALL}
                  weight={ICON_WEIGHT}
                  aria-hidden="true"
                  className={row.isServer ? 'text-danger' : 'text-warning'}
                />
                <span>{row.serviceLabel}</span>
              </span>
            </TableCell>
            <TableCell>
              <span title={row.tooltip}>{row.whatHappened}</span>
            </TableCell>
            <TableCell align={TABLE_ALIGN.END} className="tabular-nums">
              {row.repeats}
            </TableCell>
          </TableRow>
        ))}
      </tbody>
    </Table>
  );
}
