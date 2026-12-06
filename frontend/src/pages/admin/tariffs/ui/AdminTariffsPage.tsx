import { PlusIcon } from '@phosphor-icons/react';
import { type ReactNode, useMemo, useState } from 'react';
import {
  DESKTOP_MEDIA_QUERY,
  ICON_SIZE,
  ICON_WEIGHT,
  LIST_COLLECTION,
  LIST_STATUS,
} from '@/shared/config';
import { useMediaQuery } from '@/shared/lib/dom';
import { normalizePageNumber, totalPagesOf, usePageSizePreference } from '@/shared/lib/list-params';
import { Button } from '@/shared/ui/button';
import { placePrimaryAction, usePrimaryActionPlace } from '@/shared/ui/empty-state';
import { PageTitle } from '@/shared/ui/page-title';
import { ADMIN_TARIFFS_TEXTS as TEXTS } from '../config/texts';
import { DEFAULT_TARIFF_SORT, sortTariffs, type TariffSort } from '../lib/tariffs-sort';
import { useTariffEdit } from '../model/useTariffEdit';
import { useTariffStatus } from '../model/useTariffStatus';
import { useTariffs } from '../model/useTariffs';
import { OffDialog } from './OffDialog';
import { TariffsContentView } from './TariffsContentView';
import { TariffSheet } from './TariffSheet';

const ADD_ICON = <PlusIcon size={ICON_SIZE.MEDIUM} weight={ICON_WEIGHT} aria-hidden="true" />;

function TariffsHeader({ action }: { action: ReactNode }) {
  return (
    <header className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-4 gap-y-3 lg:gap-y-1">
      <PageTitle>{TEXTS.TITLE}</PageTitle>
      <div className="lg:row-span-2 lg:self-center">{action}</div>
      <p className="col-span-2 text-small text-pretty text-fg-secondary lg:col-span-1">
        {TEXTS.SUBTITLE}
      </p>
    </header>
  );
}

export function AdminTariffsPage() {
  const isDesktop = useMediaQuery(DESKTOP_MEDIA_QUERY);
  const tariffs = useTariffs();
  const [sort, setSort] = useState<TariffSort>(DEFAULT_TARIFF_SORT);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = usePageSizePreference(LIST_COLLECTION.ADMIN_TARIFFS);
  const edit = useTariffEdit({
    items: tariffs.items,
    onCreated: (tariff) => {
      setPage(1);
      tariffs.prepend(tariff);
    },
    onSaved: tariffs.replace,
  });
  const status = useTariffStatus(tariffs.replace);
  const sortedItems = useMemo(() => sortTariffs(tariffs.items, sort), [tariffs.items, sort]);
  const totalPages = totalPagesOf(sortedItems.length, pageSize);
  const currentPage = normalizePageNumber(page, sortedItems.length, pageSize);
  const pagedItems = useMemo(
    () => sortedItems.slice((currentPage - 1) * pageSize, currentPage * pageSize),
    [sortedItems, currentPage, pageSize],
  );
  const isLoading = tariffs.status === LIST_STATUS.LOADING;
  const hasItems = tariffs.items.length > 0;
  const isEmpty = tariffs.status === LIST_STATUS.READY && !hasItems && edit.target === null;
  const placed = placePrimaryAction(
    <Button
      icon={ADD_ICON}
      disabled={edit.target !== null}
      onClick={() => {
        setPage(1);
        edit.startNew();
      }}
    >
      {TEXTS.NEW}
    </Button>,
    usePrimaryActionPlace({ isLoading, isEmpty }),
  );

  return (
    <div className="flex flex-col gap-4 lg:gap-6">
      <TariffsHeader action={placed.header} />
      <TariffsContentView
        isDesktop={isDesktop}
        items={pagedItems}
        total={sortedItems.length}
        page={currentPage}
        totalPages={totalPages}
        pageSize={pageSize}
        sort={sort}
        edit={edit}
        status={status}
        hasItems={hasItems}
        isLoading={isLoading}
        loadStatus={tariffs.status}
        emptyAction={placed.empty}
        onRetry={tariffs.retry}
        onPage={setPage}
        onPageSize={(size) => {
          setPageSize(size);
          setPage(1);
        }}
        onSort={(next) => {
          setSort(next);
          setPage(1);
        }}
      />
      {isDesktop || edit.target === null ? null : <TariffSheet edit={edit} />}
      <OffDialog
        tariff={status.confirming}
        onConfirm={status.confirmOff}
        onCancel={status.cancelOff}
      />
    </div>
  );
}
