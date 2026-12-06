import { LIST_STATUS, type ListPageSize } from '@/shared/config';
import type { placePrimaryAction } from '@/shared/ui/empty-state';
import { PageSizeSelect, Pagination } from '@/shared/ui/pagination';
import type { AdminTariff } from '../api/admin-tariffs';
import type { TariffSort } from '../lib/tariffs-sort';
import type { TariffEdit } from '../model/useTariffEdit';
import type { useTariffStatus } from '../model/useTariffStatus';
import type { useTariffs } from '../model/useTariffs';
import { TariffCards } from './TariffCards';
import { TariffsEmpty, TariffsFailed, TariffsSkeleton } from './TariffsStates';
import { TariffsTable } from './TariffsTable';

export type TariffsViewProps = {
  isDesktop: boolean;
  items: readonly AdminTariff[];
  total: number;
  page: number;
  totalPages: number;
  pageSize: ListPageSize;
  sort: TariffSort;
  edit: TariffEdit;
  status: ReturnType<typeof useTariffStatus>;
  hasItems: boolean;
  isLoading: boolean;
  loadStatus: ReturnType<typeof useTariffs>['status'];
  emptyAction: ReturnType<typeof placePrimaryAction>['empty'];
  onRetry: () => void;
  onPage: (page: number) => void;
  onPageSize: (size: ListPageSize) => void;
  onSort: (sort: TariffSort) => void;
};

export function TariffsContentView(props: TariffsViewProps) {
  if (!props.hasItems && props.edit.target === null) {
    if (props.isLoading) {
      return <TariffsSkeleton />;
    }
    if (props.loadStatus === LIST_STATUS.ERROR) {
      return <TariffsFailed onRetry={props.onRetry} />;
    }
    return (
      <div className="flex flex-col gap-4">
        <TariffsEmpty action={props.emptyAction} />
        <Pagination
          page={1}
          totalPages={1}
          total={0}
          pageSize={props.pageSize}
          onChange={props.onPage}
          start={<PageSizeSelect value={props.pageSize} onChange={props.onPageSize} />}
        />
      </div>
    );
  }
  const List = props.isDesktop ? TariffsTable : TariffCards;
  return (
    <List
      items={props.items}
      total={props.total}
      page={props.page}
      totalPages={props.totalPages}
      pageSize={props.pageSize}
      sort={props.sort}
      edit={props.edit}
      status={props.status}
      onPage={props.onPage}
      onPageSize={props.onPageSize}
      onSort={props.onSort}
    />
  );
}
