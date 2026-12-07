import { type AdminUserListItem } from '../api/admin-users';
import { MANAGED_ROLE, type ManagedRole } from '@/entities/admin-user';
import { type ListPageSize } from '@/shared/config';
import { ADMIN_USER_SORT, type AdminUserSort } from '../config/admin-user';
import { PageSizeSelect, Pagination } from '@/shared/ui/pagination';
import { Table, TABLE_ALIGN, TABLE_SORT, TableHeaderCell } from '@/shared/ui/table';
import { ADMIN_USERS_TEXTS as TEXTS } from '../config/texts';
import { UserRow } from './UserRow';

export type UsersPaging = {
  page: number;
  totalPages: number;
  total: number;
  pageSize: ListPageSize;
  onPage: (page: number) => void;
  onLimit: (limit: ListPageSize) => void;
};

type UsersTableProps = {
  role: ManagedRole;
  sort: AdminUserSort;
  items: readonly AdminUserListItem[];
  listSearch: string;
  isBusy: boolean;
  paging: UsersPaging;
  onSort: (sort: AdminUserSort) => void;
};

function pairSortOf(sort: AdminUserSort, ascSort: AdminUserSort, descSort: AdminUserSort) {
  if (sort === ascSort) {
    return TABLE_SORT.ASCENDING;
  }

  return sort === descSort ? TABLE_SORT.DESCENDING : undefined;
}

function togglePair(
  current: AdminUserSort,
  firstSort: AdminUserSort,
  secondSort: AdminUserSort,
  onSort: (sort: AdminUserSort) => void,
) {
  onSort(current === firstSort ? secondSort : firstSort);
}

function UsersTableHead({
  role,
  sort,
  onSort,
}: {
  role: ManagedRole;
  sort: AdminUserSort;
  onSort: (sort: AdminUserSort) => void;
}) {
  const sortProps = (
    ascSort: AdminUserSort,
    descSort: AdminUserSort,
    firstSort: AdminUserSort = ascSort,
  ) => ({
    sort: pairSortOf(sort, ascSort, descSort),
    onSort: () => togglePair(sort, firstSort, firstSort === ascSort ? descSort : ascSort, onSort),
  });

  return (
    <thead>
      <tr>
        <TableHeaderCell {...sortProps(ADMIN_USER_SORT.NAME, ADMIN_USER_SORT.NAME_DESC)}>
          {TEXTS.COLUMN_USER}
        </TableHeaderCell>
        <TableHeaderCell {...sortProps(ADMIN_USER_SORT.PHONE, ADMIN_USER_SORT.PHONE_DESC)}>
          {TEXTS.COLUMN_PHONE}
        </TableHeaderCell>
        {role === MANAGED_ROLE.COURIER ? (
          <TableHeaderCell {...sortProps(ADMIN_USER_SORT.VEHICLE, ADMIN_USER_SORT.VEHICLE_DESC)}>
            {TEXTS.COLUMN_VEHICLE}
          </TableHeaderCell>
        ) : null}
        {role === MANAGED_ROLE.MANAGER ? null : (
          <TableHeaderCell
            align={TABLE_ALIGN.END}
            {...sortProps(
              ADMIN_USER_SORT.ORDERS,
              ADMIN_USER_SORT.ORDERS_DESC,
              ADMIN_USER_SORT.ORDERS_DESC,
            )}
          >
            {role === MANAGED_ROLE.COURIER ? TEXTS.COLUMN_DELIVERED : TEXTS.COLUMN_ORDERS}
          </TableHeaderCell>
        )}
        <TableHeaderCell
          {...sortProps(ADMIN_USER_SORT.OLDEST, ADMIN_USER_SORT.NEWEST, ADMIN_USER_SORT.NEWEST)}
        >
          {TEXTS.COLUMN_CREATED}
        </TableHeaderCell>
        <TableHeaderCell
          className="min-w-38"
          {...sortProps(ADMIN_USER_SORT.STATUS, ADMIN_USER_SORT.STATUS_DESC)}
        >
          {TEXTS.COLUMN_STATUS}
        </TableHeaderCell>
        <TableHeaderCell>
          <span className="sr-only">{TEXTS.COLUMN_OPEN}</span>
        </TableHeaderCell>
      </tr>
    </thead>
  );
}

export function UsersTable({
  role,
  sort,
  items,
  listSearch,
  isBusy,
  paging,
  onSort,
}: UsersTableProps) {
  return (
    <div aria-busy={isBusy}>
      <Table
        label={TEXTS.TABLE_LABEL}
        footer={
          <Pagination
            page={paging.page}
            totalPages={paging.totalPages}
            total={paging.total}
            pageSize={paging.pageSize}
            onChange={paging.onPage}
            start={<PageSizeSelect value={paging.pageSize} onChange={paging.onLimit} />}
          />
        }
      >
        <UsersTableHead role={role} sort={sort} onSort={onSort} />
        <tbody>
          {items.map((user) => (
            <UserRow key={user.userId} user={user} role={role} listSearch={listSearch} />
          ))}
        </tbody>
      </Table>
    </div>
  );
}
