import { MANAGER_COURIER_SORT_KEY, type ManagerCourierSort } from '@/shared/staff-api';
import {
  HEADER_SORT_DIRECTION,
  headerSortState,
  nextHeaderSort,
  TableHeaderCell,
} from '@/shared/ui/table';
import { WORKSPACE_TEXTS } from '../config/workspace-texts';

type SortKey = (typeof MANAGER_COURIER_SORT_KEY)[keyof typeof MANAGER_COURIER_SORT_KEY];

export function CouriersTableHead({
  sort,
  onSort,
}: {
  sort: ManagerCourierSort;
  onSort: (sort: ManagerCourierSort) => void;
}) {
  const sortProps = (
    key: SortKey,
    firstDirection:
      | typeof HEADER_SORT_DIRECTION.ASC
      | typeof HEADER_SORT_DIRECTION.DESC = HEADER_SORT_DIRECTION.ASC,
  ) => ({
    sort: headerSortState(sort, key),
    onSort: () => onSort(nextHeaderSort(sort, key, firstDirection) as ManagerCourierSort),
  });

  return (
    <thead>
      <tr>
        <TableHeaderCell {...sortProps(MANAGER_COURIER_SORT_KEY.NAME)}>
          {WORKSPACE_TEXTS.COLUMN_COURIER}
        </TableHeaderCell>
        <TableHeaderCell {...sortProps(MANAGER_COURIER_SORT_KEY.PHONE)}>
          {WORKSPACE_TEXTS.COLUMN_PHONE}
        </TableHeaderCell>
        <TableHeaderCell {...sortProps(MANAGER_COURIER_SORT_KEY.VEHICLE)}>
          {WORKSPACE_TEXTS.COLUMN_VEHICLE}
        </TableHeaderCell>
        <TableHeaderCell {...sortProps(MANAGER_COURIER_SORT_KEY.STATUS)}>
          {WORKSPACE_TEXTS.COLUMN_STATUS}
        </TableHeaderCell>
        <TableHeaderCell
          {...sortProps(MANAGER_COURIER_SORT_KEY.RATING, HEADER_SORT_DIRECTION.DESC)}
        >
          {WORKSPACE_TEXTS.COLUMN_RATING}
        </TableHeaderCell>
        <TableHeaderCell {...sortProps(MANAGER_COURIER_SORT_KEY.ACTIVE_ORDER)}>
          <span className="inline-block max-w-24 text-start leading-tight whitespace-normal">
            {WORKSPACE_TEXTS.COLUMN_ORDER}
          </span>
        </TableHeaderCell>
        <TableHeaderCell
          {...sortProps(MANAGER_COURIER_SORT_KEY.ACTIVITY, HEADER_SORT_DIRECTION.DESC)}
        >
          <span className="inline-block max-w-24 text-start leading-tight whitespace-normal">
            {WORKSPACE_TEXTS.COLUMN_ACTIVITY}
          </span>
        </TableHeaderCell>
        <TableHeaderCell>
          <span className="sr-only">{WORKSPACE_TEXTS.COLUMN_ACTIONS}</span>
        </TableHeaderCell>
      </tr>
    </thead>
  );
}
