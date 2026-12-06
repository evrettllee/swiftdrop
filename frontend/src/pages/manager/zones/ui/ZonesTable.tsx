import type { ListPageSize } from '@/shared/config';
import type { ManagerZone } from '@/shared/staff-api';
import { PageSizeSelect, Pagination } from '@/shared/ui/pagination';
import {
  HEADER_SORT_DIRECTION,
  headerSortState,
  nextHeaderSort,
  Table,
  TABLE_ALIGN,
  TableCell,
  TableHeaderCell,
  TableRow,
} from '@/shared/ui/table';
import { COLUMN_TEXTS, MANAGER_ZONES_TEXTS as TEXTS } from '../config/texts';
import { zoneArea, zoneUpdated } from '../lib/zone-format';
import { ZONE_SORT_KEY, type ZoneListSort } from '../lib/zone-list';
import { ZoneEditLink } from './ZoneEditLink';
import { ZoneName } from './ZoneName';
import { ZoneStatusSwitch } from './ZoneStatusSwitch';

export type ZoneListProps = {
  zones: readonly ManagerZone[];
  total: number;
  page: number;
  totalPages: number;
  pageSize: ListPageSize;
  sort: ZoneListSort;
  selectedId: number | null;
  isPending: (zoneId: number) => boolean;
  onSelect: (zoneId: number) => void;
  onToggle: (zone: ManagerZone, isActive: boolean) => void;
  onPage: (page: number) => void;
  onPageSize: (size: ListPageSize) => void;
  onSort: (sort: ZoneListSort) => void;
};

const ZONE_SORT_COLUMNS = [
  { key: ZONE_SORT_KEY.NAME, label: COLUMN_TEXTS.ZONE, align: undefined, desc: false },
  { key: ZONE_SORT_KEY.TARIFF, label: COLUMN_TEXTS.TARIFF, align: undefined, desc: false },
  { key: ZONE_SORT_KEY.PRIORITY, label: COLUMN_TEXTS.PRIORITY, align: TABLE_ALIGN.END, desc: true },
  { key: ZONE_SORT_KEY.AREA, label: COLUMN_TEXTS.AREA, align: TABLE_ALIGN.END, desc: true },
  { key: ZONE_SORT_KEY.UPDATED, label: COLUMN_TEXTS.UPDATED, align: undefined, desc: true },
  {
    key: ZONE_SORT_KEY.STATUS,
    label: COLUMN_TEXTS.STATUS,
    align: undefined,
    desc: true,
    className: 'min-w-38',
  },
] as const;

function ZonesTableHead({
  sort,
  onSort,
}: {
  sort: ZoneListSort;
  onSort: (sort: ZoneListSort) => void;
}) {
  return (
    <thead>
      <tr>
        {ZONE_SORT_COLUMNS.map((column) => (
          <TableHeaderCell
            key={column.key}
            align={column.align}
            className={'className' in column ? column.className : undefined}
            sort={headerSortState(sort, column.key)}
            onSort={() =>
              onSort(
                nextHeaderSort(
                  sort,
                  column.key,
                  column.desc ? HEADER_SORT_DIRECTION.DESC : HEADER_SORT_DIRECTION.ASC,
                ),
              )
            }
          >
            {column.label}
          </TableHeaderCell>
        ))}
        <TableHeaderCell align={TABLE_ALIGN.END}>
          <span className="sr-only">{COLUMN_TEXTS.ACTIONS}</span>
        </TableHeaderCell>
      </tr>
    </thead>
  );
}

export function ZonesTable({
  zones,
  total,
  page,
  totalPages,
  pageSize,
  sort,
  selectedId,
  isPending,
  onSelect,
  onToggle,
  onPage,
  onPageSize,
  onSort,
}: ZoneListProps) {
  return (
    <Table
      label={TEXTS.TABLE_LABEL}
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
      <ZonesTableHead sort={sort} onSort={onSort} />
      <tbody>
        {zones.map((zone) => (
          <TableRow key={zone.id} isSelected={zone.id === selectedId}>
            <TableCell>
              <ZoneName zone={zone} isSelected={zone.id === selectedId} onSelect={onSelect} />
            </TableCell>
            <TableCell>{zone.tariff.name}</TableCell>
            <TableCell align={TABLE_ALIGN.END} className="tabular-nums">
              {zone.priority}
            </TableCell>
            <TableCell align={TABLE_ALIGN.END} className="whitespace-nowrap tabular-nums">
              {zoneArea(zone)}
            </TableCell>
            <TableCell className="whitespace-nowrap text-fg-secondary tabular-nums">
              {zoneUpdated(zone)}
            </TableCell>
            <TableCell>
              <ZoneStatusSwitch zone={zone} isPending={isPending(zone.id)} onToggle={onToggle} />
            </TableCell>
            <TableCell align={TABLE_ALIGN.END}>
              <ZoneEditLink zone={zone} />
            </TableCell>
          </TableRow>
        ))}
      </tbody>
    </Table>
  );
}
