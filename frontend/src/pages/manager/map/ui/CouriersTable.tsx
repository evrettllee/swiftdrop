import { MagnifyingGlassIcon, UsersIcon } from '@phosphor-icons/react';
import type { ListPageSize } from '@/shared/config';
import type { ManagerCourierSort } from '@/shared/staff-api';
import { EmptyState } from '@/shared/ui/empty-state';
import { PageSizeSelect, Pagination } from '@/shared/ui/pagination';
import { Table } from '@/shared/ui/table';
import { MANAGER_MAP_TEXTS as TEXTS } from '../config/texts';
import { WORKSPACE_TEXTS } from '../config/workspace-texts';
import type { LiveCourier } from '../lib/courier-state';
import { courierEmptyText } from '../lib/courier-view';
import { CourierTableRow } from './CourierTableRow';
import { CouriersTableHead } from './CouriersTableHead';

type CouriersTableProps = {
  couriers: readonly LiveCourier[];
  now: number;
  selectedId: number | null;
  sort: ManagerCourierSort;
  page: number;
  totalPages: number;
  total: number;
  limit: ListPageSize;
  isBusy: boolean;
  search: string | null;
  hasStateFilter: boolean;
  hasVehicleFilter: boolean;
  onSort: (sort: ManagerCourierSort) => void;
  onPage: (page: number) => void;
  onLimit: (limit: ListPageSize) => void;
  onSelect: (courierId: number) => void;
  onShowOnMap: (courierId: number) => void;
};

export function CouriersTable({
  couriers,
  now,
  selectedId,
  sort,
  page,
  totalPages,
  total,
  limit,
  isBusy,
  search,
  hasStateFilter,
  hasVehicleFilter,
  onSort,
  onPage,
  onLimit,
  onSelect,
  onShowOnMap,
}: CouriersTableProps) {
  const footer = (
    <Pagination
      page={page}
      totalPages={totalPages}
      total={total}
      pageSize={limit}
      onChange={onPage}
      start={<PageSizeSelect value={limit} onChange={onLimit} />}
    />
  );

  if (couriers.length === 0) {
    const text = courierEmptyText(search, hasStateFilter, hasVehicleFilter);

    return (
      <div
        aria-busy={isBusy}
        className="flex flex-col gap-4 rounded-lg bg-surface p-6 shadow-md dark:border dark:border-border"
      >
        {text === null ? (
          <EmptyState icon={UsersIcon} title={TEXTS.NOBODY_TITLE} text={TEXTS.NOBODY_TEXT} />
        ) : (
          <EmptyState icon={MagnifyingGlassIcon} title={TEXTS.EMPTY_TITLE} text={text} />
        )}
        <div className="border-t border-border pt-3">{footer}</div>
      </div>
    );
  }

  return (
    <div aria-busy={isBusy}>
      <Table label={WORKSPACE_TEXTS.TABLE_LABEL} footer={footer}>
        <CouriersTableHead sort={sort} onSort={onSort} />
        <tbody>
          {couriers.map((courier) => (
            <CourierTableRow
              key={courier.courierId}
              courier={courier}
              now={now}
              isSelected={courier.courierId === selectedId}
              onSelect={onSelect}
              onShowOnMap={onShowOnMap}
            />
          ))}
        </tbody>
      </Table>
    </div>
  );
}
