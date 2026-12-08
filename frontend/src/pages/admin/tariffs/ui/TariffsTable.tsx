import type { ListPageSize } from '@/shared/config';
import { PageSizeSelect, Pagination } from '@/shared/ui/pagination';
import {
  HEADER_SORT_DIRECTION,
  headerSortState,
  nextHeaderSort,
  Table,
  TABLE_ALIGN,
  TableHeaderCell,
} from '@/shared/ui/table';
import type { AdminTariff } from '../api/admin-tariffs';
import { ADMIN_TARIFFS_TEXTS as TEXTS } from '../config/texts';
import { TARIFF_SORT_KEY, type TariffSort } from '../lib/tariffs-sort';
import type { TariffEdit } from '../model/useTariffEdit';
import { NEW_TARIFF } from '../model/useTariffEdit';
import type { useTariffStatus } from '../model/useTariffStatus';
import { TariffEditRow } from './TariffEditRow';
import { TariffRow } from './TariffRow';

type TariffsTableProps = {
  items: readonly AdminTariff[];
  total: number;
  page: number;
  totalPages: number;
  pageSize: ListPageSize;
  sort: TariffSort;
  edit: TariffEdit;
  status: ReturnType<typeof useTariffStatus>;
  onPage: (page: number) => void;
  onPageSize: (size: ListPageSize) => void;
  onSort: (sort: TariffSort) => void;
};

const NUMERIC_SORT_COLUMNS = [
  { key: TARIFF_SORT_KEY.KM, label: TEXTS.COLUMN_KM },
  { key: TARIFF_SORT_KEY.KG, label: TEXTS.COLUMN_KG },
  { key: TARIFF_SORT_KEY.MIN, label: TEXTS.COLUMN_MIN },
  { key: TARIFF_SORT_KEY.FRAGILE, label: TEXTS.COLUMN_FRAGILE },
] as const;

function TariffsTableHead({
  sort,
  onSort,
}: {
  sort: TariffSort;
  onSort: (sort: TariffSort) => void;
}) {
  const toggleSort = (key: (typeof TARIFF_SORT_KEY)[keyof typeof TARIFF_SORT_KEY], desc = false) =>
    onSort(
      nextHeaderSort(sort, key, desc ? HEADER_SORT_DIRECTION.DESC : HEADER_SORT_DIRECTION.ASC),
    );

  return (
    <thead>
      <tr>
        <TableHeaderCell
          sort={headerSortState(sort, TARIFF_SORT_KEY.NAME)}
          onSort={() => toggleSort(TARIFF_SORT_KEY.NAME)}
        >
          {TEXTS.COLUMN_NAME}
        </TableHeaderCell>
        {NUMERIC_SORT_COLUMNS.map((column) => (
          <TableHeaderCell
            key={column.key}
            align={TABLE_ALIGN.END}
            sort={headerSortState(sort, column.key)}
            onSort={() => toggleSort(column.key)}
          >
            {column.label}
          </TableHeaderCell>
        ))}
        <TableHeaderCell
          sort={headerSortState(sort, TARIFF_SORT_KEY.ZONES)}
          onSort={() => toggleSort(TARIFF_SORT_KEY.ZONES, true)}
        >
          {TEXTS.COLUMN_ZONES}
        </TableHeaderCell>
        <TableHeaderCell
          sort={headerSortState(sort, TARIFF_SORT_KEY.UPDATED)}
          onSort={() => toggleSort(TARIFF_SORT_KEY.UPDATED, true)}
        >
          {TEXTS.COLUMN_CHANGED}
        </TableHeaderCell>
        <TableHeaderCell
          className="min-w-38"
          sort={headerSortState(sort, TARIFF_SORT_KEY.STATUS)}
          onSort={() => toggleSort(TARIFF_SORT_KEY.STATUS, true)}
        >
          {TEXTS.COLUMN_STATUS}
        </TableHeaderCell>
        <TableHeaderCell>
          <span className="sr-only">{TEXTS.COLUMN_ACTIONS}</span>
        </TableHeaderCell>
      </tr>
    </thead>
  );
}

export function TariffsTable({
  items,
  total,
  page,
  totalPages,
  pageSize,
  sort,
  edit,
  status,
  onPage,
  onPageSize,
  onSort,
}: TariffsTableProps) {
  const isLocked = edit.target !== null;

  return (
    <Table
      label={TEXTS.TABLE_LABEL}
      footer={
        total > 0 ? (
          <Pagination
            page={page}
            totalPages={totalPages}
            total={total}
            pageSize={pageSize}
            onChange={onPage}
            start={<PageSizeSelect value={pageSize} onChange={onPageSize} />}
          />
        ) : undefined
      }
    >
      <TariffsTableHead sort={sort} onSort={onSort} />
      <tbody>
        {edit.target === NEW_TARIFF ? <TariffEditRow tariff={null} edit={edit} /> : null}
        {items.map((tariff) =>
          edit.target === tariff.tariffId ? (
            <TariffEditRow key={tariff.tariffId} tariff={tariff} edit={edit} />
          ) : (
            <TariffRow
              key={tariff.tariffId}
              tariff={tariff}
              isLocked={isLocked}
              isBusy={status.busyId === tariff.tariffId}
              isFocusTarget={edit.focusId === tariff.tariffId}
              onFocused={edit.clearFocus}
              onEdit={edit.startEdit}
              onToggle={status.toggle}
            />
          ),
        )}
      </tbody>
    </Table>
  );
}
