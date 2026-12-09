import type { useCollectionListParams } from '@/shared/lib/list-params';
import { SUPPORT_VIEW, type SupportView } from '@/shared/support-api';
import { TabPanel, Tabs } from '@/shared/ui/tabs';
import { DEFAULT_SORTS, type SUPPORT_PARAMS_CONFIG } from '../config/params';
import { MANAGER_SUPPORT_TEXTS as TEXTS, VIEW_LABELS } from '../config/texts';
import { queueEmpty } from '../lib/queue-empty';
import type { useSupportQueue } from '../model/useSupportQueue';
import type { useSupportSelection } from '../model/useSupportSelection';
import { SupportAppliedFilters } from './SupportAppliedFilters';
import { SupportFilters } from './SupportFilters';
import { SupportToolbar } from './SupportToolbar';
import { TicketQueue } from './TicketQueue';

const VIEWS: readonly SupportView[] = [
  SUPPORT_VIEW.AWAITING,
  SUPPORT_VIEW.OPEN,
  SUPPORT_VIEW.CLOSED,
];

const TABS_ID = 'support-tabs';

type SupportLeftPaneProps = {
  isDesktop: boolean;
  now: Date;
  params: ReturnType<typeof useCollectionListParams<typeof SUPPORT_PARAMS_CONFIG.defaults>>;
  queue: ReturnType<typeof useSupportQueue>;
  selection: ReturnType<typeof useSupportSelection>;
  hasFilters: boolean;
  isFiltered: boolean;
};

export function SupportLeftPane({
  isDesktop,
  now,
  params,
  queue,
  selection,
  hasFilters,
  isFiltered,
}: SupportLeftPaneProps) {
  const { values, update, setLimit } = params;
  const counts = queue.counts;
  const tabs = VIEWS.map((id) => ({ id, label: VIEW_LABELS[id], count: counts?.[id] ?? null }));

  return (
    <>
      <div className="shrink-0 border-b border-border bg-surface">
        <div className="px-2.5 pt-1">
          <Tabs
            layout="fit"
            density="compact"
            tabs={tabs}
            value={values.view}
            onChange={(view) => update({ view })}
            label={TEXTS.TABS}
            idPrefix={TABS_ID}
          />
        </div>
        <div className="flex flex-col gap-2.5 px-3 py-3">
          <SupportToolbar
            isDesktop={isDesktop}
            searchText={params.searchText}
            role={values.role}
            sort={values.sort ?? DEFAULT_SORTS[values.view]}
            filters={
              <SupportFilters
                isDesktop={isDesktop}
                value={values}
                view={values.view}
                applied={queue.filters}
                now={now}
                onApply={update}
              />
            }
            onSearchChange={params.setSearchText}
            onRoleChange={(role) => update({ role })}
            onSortChange={(sort) =>
              update({ sort: sort === DEFAULT_SORTS[values.view] ? null : sort })
            }
          />
          <SupportAppliedFilters value={values} now={now} onChange={update} />
        </div>
      </div>
      {VIEWS.map((view) => (
        <TabPanel
          key={view}
          idPrefix={TABS_ID}
          id={view}
          activeId={values.view}
          className="min-h-0 flex-1"
        >
          <TicketQueue
            list={queue.list}
            page={values.page}
            limit={values.limit}
            empty={queueEmpty(values.view, queue.search, hasFilters)}
            isFiltered={isFiltered}
            selectedId={values.ticket}
            onSelect={selection.selectTicket}
            onPage={(page) => update({ page })}
            onLimit={setLimit}
          />
        </TabPanel>
      ))}
    </>
  );
}
