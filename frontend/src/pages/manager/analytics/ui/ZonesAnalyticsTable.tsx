import type { ListPageSize } from '@/shared/config';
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
import { ZONE_TEXTS as TEXTS } from '../config/texts';
import { ZONE_SORT_KEY, type ZoneRowView, type ZoneSort } from '../lib/zones-view';

const NUMERIC_COLUMNS = [
  { key: ZONE_SORT_KEY.ORDERS, label: TEXTS.COL_ORDERS },
  { key: ZONE_SORT_KEY.ON_TIME, label: TEXTS.COL_ON_TIME },
  { key: ZONE_SORT_KEY.AVG_TIME, label: TEXTS.COL_AVG_TIME },
  { key: ZONE_SORT_KEY.MANUAL, label: TEXTS.COL_MANUAL },
  { key: ZONE_SORT_KEY.REVENUE, label: TEXTS.COL_REVENUE },
] as const;

type ZonesAnalyticsTableProps = {
  rows: readonly ZoneRowView[];
  total: number;
  page: number;
  totalPages: number;
  pageSize: ListPageSize;
  sort: ZoneSort;
  onPage: (page: number) => void;
  onPageSize: (size: ListPageSize) => void;
  onSort: (sort: ZoneSort) => void;
};

export function ZonesAnalyticsTable({
  rows,
  total,
  page,
  totalPages,
  pageSize,
  sort,
  onPage,
  onPageSize,
  onSort,
}: ZonesAnalyticsTableProps) {
  return (
    <Table
      label={TEXTS.TITLE}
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
      <thead>
        <TableRow>
          <TableHeaderCell
            sort={headerSortState(sort, ZONE_SORT_KEY.NAME)}
            onSort={() =>
              onSort(nextHeaderSort(sort, ZONE_SORT_KEY.NAME, HEADER_SORT_DIRECTION.ASC))
            }
          >
            {TEXTS.COL_ZONE}
          </TableHeaderCell>
          {NUMERIC_COLUMNS.map((column) => (
            <TableHeaderCell
              key={column.key}
              align={TABLE_ALIGN.END}
              sort={headerSortState(sort, column.key)}
              onSort={() => onSort(nextHeaderSort(sort, column.key, HEADER_SORT_DIRECTION.DESC))}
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
  );
}
