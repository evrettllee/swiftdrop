import type { ListPageSize } from '@/shared/config';
import { PageSizeSelect, Pagination } from '@/shared/ui/pagination';
import { Table } from '@/shared/ui/table';
import type { AdminTariff } from '../api/admin-tariffs';
import { ADMIN_TARIFFS_TEXTS as TEXTS } from '../config/texts';
import type { TariffSort } from '../lib/tariffs-sort';
import type { TariffEdit } from '../model/useTariffEdit';
import { NEW_TARIFF } from '../model/useTariffEdit';
import { useTariffTableLayout } from '../model/useTariffTableLayout';
import type { useTariffStatus } from '../model/useTariffStatus';
import { TariffEditRow } from './TariffEditRow';
import { TariffRow } from './TariffRow';
import { TariffsTableHead } from './TariffsTableHead';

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
  const { containerRef, isCompactEdit, viewportWidth } = useTariffTableLayout();

  return (
    <div ref={containerRef}>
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
          {edit.target === NEW_TARIFF ? (
            <TariffEditRow
              tariff={null}
              edit={edit}
              isCompact={isCompactEdit}
              viewportWidth={viewportWidth}
            />
          ) : null}
          {items.map((tariff) =>
            edit.target === tariff.tariffId ? (
              <TariffEditRow
                key={tariff.tariffId}
                tariff={tariff}
                edit={edit}
                isCompact={isCompactEdit}
                viewportWidth={viewportWidth}
              />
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
    </div>
  );
}
