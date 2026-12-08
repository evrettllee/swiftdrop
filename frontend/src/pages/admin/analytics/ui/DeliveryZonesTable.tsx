import type { DeliveryZoneSort } from '@/shared/analytics-api';
import { DELIVERY_ZONE_SORT_KEY } from '@/shared/analytics-api';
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
import { DELIVERY_TEXTS } from '../config/tab-texts';
import type { ZoneRowView } from '../lib/delivery-zones-view';

const NUMERIC_COLUMNS = [
  { key: DELIVERY_ZONE_SORT_KEY.ORDERS, label: DELIVERY_TEXTS.COL_ORDERS },
  { key: DELIVERY_ZONE_SORT_KEY.ON_TIME, label: DELIVERY_TEXTS.COL_ON_TIME },
  { key: DELIVERY_ZONE_SORT_KEY.AVG_TIME, label: DELIVERY_TEXTS.COL_AVG_TIME },
  { key: DELIVERY_ZONE_SORT_KEY.MANUAL, label: DELIVERY_TEXTS.COL_MANUAL },
  { key: DELIVERY_ZONE_SORT_KEY.REVENUE, label: DELIVERY_TEXTS.COL_REVENUE },
] as const;

function DeliveryZonesHead({
  sort,
  onSort,
}: {
  sort: DeliveryZoneSort;
  onSort: (sort: DeliveryZoneSort) => void;
}) {
  return (
    <thead>
      <TableRow>
        <TableHeaderCell
          sort={headerSortState(sort, DELIVERY_ZONE_SORT_KEY.NAME)}
          onSort={() =>
            onSort(nextHeaderSort(sort, DELIVERY_ZONE_SORT_KEY.NAME, HEADER_SORT_DIRECTION.ASC))
          }
        >
          {DELIVERY_TEXTS.COL_ZONE}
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
  );
}

export function DeliveryZonesTable({
  paged,
  total,
  page,
  totalPages,
  pageSize,
  sort,
  onPage,
  onPageSize,
  onSort,
}: {
  paged: readonly ZoneRowView[];
  total: number;
  page: number;
  totalPages: number;
  pageSize: ListPageSize;
  sort: DeliveryZoneSort;
  onPage: (page: number) => void;
  onPageSize: (size: ListPageSize) => void;
  onSort: (sort: DeliveryZoneSort) => void;
}) {
  return (
    <Table
      label={DELIVERY_TEXTS.ZONES_TITLE}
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
      <DeliveryZonesHead sort={sort} onSort={onSort} />
      <tbody>
        {paged.map((zone) => (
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
