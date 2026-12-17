import {
  HEADER_SORT_DIRECTION,
  headerSortState,
  nextHeaderSort,
  TABLE_ALIGN,
  TableHeaderCell,
} from '@/shared/ui/table';
import { ADMIN_TARIFFS_TEXTS as TEXTS } from '../config/texts';
import { TARIFF_SORT_KEY, type TariffSort } from '../lib/tariffs-sort';

const NUMERIC_SORT_COLUMNS = [
  { key: TARIFF_SORT_KEY.KM, label: TEXTS.COLUMN_KM },
  { key: TARIFF_SORT_KEY.KG, label: TEXTS.COLUMN_KG },
  { key: TARIFF_SORT_KEY.MIN, label: TEXTS.COLUMN_MIN },
  { key: TARIFF_SORT_KEY.FRAGILE, label: TEXTS.COLUMN_FRAGILE },
] as const;

type TariffsTableHeadProps = {
  sort: TariffSort;
  onSort: (sort: TariffSort) => void;
};

export function TariffsTableHead({ sort, onSort }: TariffsTableHeadProps) {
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
