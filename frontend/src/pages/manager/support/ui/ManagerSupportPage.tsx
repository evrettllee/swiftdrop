import { useMemo } from 'react';
import { DESKTOP_MEDIA_QUERY, LIST_COLLECTION } from '@/shared/config';
import { useMinuteNow } from '@/shared/lib/clock';
import { useMediaQuery, useResizableSplitPanel } from '@/shared/lib/dom';
import { useCollectionListParams } from '@/shared/lib/list-params';
import { PageTitle } from '@/shared/ui/page-title';
import { SUPPORT_PARAMS_CONFIG } from '../config/params';
import { MANAGER_SUPPORT_TEXTS as TEXTS } from '../config/texts';
import { SUPPORT_SPLIT_BOUNDS } from '../config/workspace';
import { countFilters } from '../model/support-filters';
import { useSupportWorkspacePreferences } from '../model/support-workspace-preferences';
import { useSupportQueue } from '../model/useSupportQueue';
import { useSupportSelection } from '../model/useSupportSelection';
import { SupportLayout } from './SupportLayout';
import { SupportLeftPane } from './SupportLeftPane';

export function ManagerSupportPage() {
  const isDesktop = useMediaQuery(DESKTOP_MEDIA_QUERY);
  const nowMs = useMinuteNow();
  const now = useMemo(() => new Date(nowMs), [nowMs]);
  const params = useCollectionListParams(SUPPORT_PARAMS_CONFIG, LIST_COLLECTION.MANAGER_SUPPORT);
  const wsPrefs = useSupportWorkspacePreferences();
  const resizable = useResizableSplitPanel(
    wsPrefs.panelWidth,
    SUPPORT_SPLIT_BOUNDS,
    wsPrefs.setPanelWidth,
  );
  const queue = useSupportQueue(params);
  const selection = useSupportSelection(params, queue);
  const hasFilters = params.values.role !== null || countFilters(params.values) > 0;
  const isFiltered = queue.search !== null || hasFilters;
  const isQueueEmpty =
    queue.list.data !== null && queue.list.message === null && queue.list.data.items.length === 0;

  return (
    <div className="flex flex-col gap-4 lg:h-[max(30rem,calc(100dvh-7.75rem))] lg:gap-5 min-[80rem]:h-[max(32rem,calc(100dvh-9.75rem))]">
      <PageTitle>{TEXTS.TITLE}</PageTitle>
      <SupportLayout
        isDesktop={isDesktop}
        leftPane={
          <SupportLeftPane
            isDesktop={isDesktop}
            now={now}
            params={params}
            queue={queue}
            selection={selection}
            hasFilters={hasFilters}
            isFiltered={isFiltered}
          />
        }
        ticketId={params.values.ticket}
        isQueueEmpty={isQueueEmpty}
        splitContainerRef={resizable.containerRef}
        splitWidth={resizable.width}
        minSplitWidth={resizable.minWidth}
        maxSplitWidth={resizable.maxWidth}
        separatorProps={resizable.separatorProps}
        onTicketClosed={selection.handleTicketClosed}
        onTicketSynced={selection.setSyncedTicket}
        onBack={selection.navigateBackToQueue}
      />
    </div>
  );
}
