import { BlockLoader } from '@/shared/ui/page-loader';
import { PageSizeSelect, Pagination } from '@/shared/ui/pagination';
import { totalPagesOf } from '@/shared/lib/list-params';
import type { useCourierMapWorkspace } from '../model/useCourierMapWorkspace';
import { CouriersList } from './CouriersList';
import { CouriersTable } from './CouriersTable';

export function ManagerCollectionView({
  mode,
  isDesktop,
  ws,
}: {
  mode: 'list' | 'table';
  isDesktop: boolean;
  ws: ReturnType<typeof useCourierMapWorkspace>;
}) {
  const { page, splitScroll, handleShowOnMap } = ws;
  const { params } = page;

  if (!page.hasListData) {
    return page.isListFailed ? null : <BlockLoader className="py-24" />;
  }

  const totalPages = totalPagesOf(page.listTotal, params.values.limit);
  const filterProps = {
    couriers: page.listShown,
    now: page.now,
    selectedId: page.selectedId,
    search: page.query.search,
    hasStateFilter: params.values.state !== null,
    hasVehicleFilter: params.values.vehicleType.length > 0,
    onSelect: page.select,
    onShowOnMap: handleShowOnMap,
  };

  if (mode === 'table') {
    return (
      <CouriersTable
        {...filterProps}
        sort={params.values.sort}
        page={params.values.page}
        totalPages={totalPages}
        total={page.listTotal}
        limit={params.values.limit}
        isBusy={page.isListLoading}
        onSort={(sort) => params.update({ sort })}
        onPage={(nextPage) => params.update({ page: nextPage })}
        onLimit={params.setLimit}
      />
    );
  }

  return (
    <CouriersList
      {...filterProps}
      isLoading={page.isListLoading}
      isScrollSplit={isDesktop}
      scrollRef={isDesktop ? splitScroll.scrollRef : undefined}
      onScroll={isDesktop ? splitScroll.onScroll : undefined}
      footer={
        page.listTotal > 0 ? (
          <Pagination
            page={params.values.page}
            totalPages={totalPages}
            total={page.listTotal}
            pageSize={params.values.limit}
            onChange={(nextPage) => params.update({ page: nextPage })}
            start={<PageSizeSelect value={params.values.limit} onChange={params.setLimit} />}
          />
        ) : undefined
      }
    />
  );
}
