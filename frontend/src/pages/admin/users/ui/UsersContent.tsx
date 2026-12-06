import type { ReactNode } from 'react';
import { useSearchParams } from 'react-router';
import { LIST_STATUS } from '@/shared/config';
import { PageSizeSelect, Pagination } from '@/shared/ui/pagination';
import type { useAdminUsers } from '../model/useAdminUsers';
import { UserCards } from './UserCards';
import { UsersEmpty, UsersFailed, UsersSkeleton } from './UsersStates';
import { UsersTable } from './UsersTable';

type UsersContentProps = {
  users: ReturnType<typeof useAdminUsers>;
  isDesktop: boolean;
  emptyAction: ReactNode;
};

export function UsersContent({ users, isDesktop, emptyAction }: UsersContentProps) {
  const { values, list, change, setLimit } = users;
  const [searchParams] = useSearchParams();
  const listSearch = searchParams.toString();
  const isEmpty = list.items.length === 0;
  const paging = {
    page: values.page,
    totalPages: Math.max(1, list.totalPages),
    total: list.total,
    pageSize: values.limit,
    onPage: (page: number) => change({ page }),
    onLimit: setLimit,
  };

  if (isEmpty && list.status === LIST_STATUS.LOADING) {
    return <UsersSkeleton />;
  }

  if (isEmpty && list.status === LIST_STATUS.ERROR) {
    return <UsersFailed message={list.message} onRetry={list.retry} />;
  }

  if (isEmpty) {
    return (
      <div className="flex flex-col gap-4">
        <UsersEmpty role={values.role} isFiltered={users.isFiltered} action={emptyAction} />
        <Pagination
          page={1}
          totalPages={1}
          total={0}
          pageSize={values.limit}
          onChange={paging.onPage}
          start={<PageSizeSelect value={values.limit} onChange={setLimit} />}
        />
      </div>
    );
  }

  return isDesktop ? (
    <UsersTable
      role={values.role}
      sort={values.sort}
      items={list.items}
      listSearch={listSearch}
      isBusy={users.isLoading}
      paging={paging}
      onSort={(sort) => change({ sort })}
    />
  ) : (
    <UserCards
      role={values.role}
      items={list.items}
      listSearch={listSearch}
      isBusy={users.isLoading}
      paging={paging}
    />
  );
}
