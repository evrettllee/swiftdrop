import { ArrowLeftIcon, ArrowsDownUpIcon, PlusIcon } from '@phosphor-icons/react';
import { Link, useNavigate } from 'react-router';
import {
  COLOR_TRANSITION_CLASS,
  DESKTOP_MEDIA_QUERY,
  ICON_SIZE,
  ICON_WEIGHT,
  LIST_COLLECTION,
} from '@/shared/config';
import { useMediaQuery } from '@/shared/lib/dom';
import { usePageSizePreference } from '@/shared/lib/list-params';
import { useAppSocket } from '@/shared/realtime';
import { getSupportTicketPath } from '@/shared/routes';
import { SUPPORT_TICKET_STATUS } from '@/shared/staff-api';
import { SUPPORT_SORT, type SupportSort } from '@/shared/support-api';
import { Button } from '@/shared/ui/button';
import { placePrimaryAction, usePrimaryActionPlace } from '@/shared/ui/empty-state';
import { PageTitle } from '@/shared/ui/page-title';
import { Select, SELECT_LABEL } from '@/shared/ui/select';
import { TabPanel, Tabs } from '@/shared/ui/tabs';
import { showToast } from '@/shared/ui/toast';
import { NEW_TICKET_TEXTS } from '../config/new-ticket';
import { SUPPORT_SORT_LABELS, SUPPORT_TEXTS, TAB_LABELS } from '../config/texts';
import { useMyTickets } from '../model/useMyTickets';
import { useSupportParams } from '../model/useSupportParams';
import { useSupportRole } from '../model/useSupportRole';
import { NewTicketDialog } from './NewTicketDialog';
import { TicketList } from './TicketList';

const TABS_ID = 'support-tabs';
const STATUSES = [SUPPORT_TICKET_STATUS.OPEN, SUPPORT_TICKET_STATUS.CLOSED] as const;
const SORT_OPTIONS = Object.values(SUPPORT_SORT).map((value) => ({
  value,
  label: SUPPORT_SORT_LABELS[value],
}));
const PLUS = <PlusIcon size={ICON_SIZE.MEDIUM} weight={ICON_WEIGHT} aria-hidden="true" />;

function SupportNewDialog({
  params,
  role,
  onNavigate,
}: {
  params: ReturnType<typeof useSupportParams>;
  role: ReturnType<typeof useSupportRole>;
  onNavigate: (ticketId: number) => void;
}) {
  if (!params.isNewOpen) {
    return null;
  }

  return (
    <NewTicketDialog
      role={role}
      initialOrderId={params.orderId}
      onClose={params.closeNew}
      onCreated={onNavigate}
      onAlreadyOpen={(ticketId) => {
        showToast({
          key: `support-open:${ticketId}`,
          variant: 'info',
          title: NEW_TICKET_TEXTS.ALREADY_OPEN,
          text: '',
        });
        onNavigate(ticketId);
      }}
    />
  );
}

export function SupportPage() {
  useAppSocket();
  const isDesktop = useMediaQuery(DESKTOP_MEDIA_QUERY);
  const role = useSupportRole();
  const params = useSupportParams();
  const [pageSize, setPageSize] = usePageSizePreference(LIST_COLLECTION.SUPPORT_TICKETS);
  const tickets = useMyTickets(params.status, params.sort, pageSize);
  const navigate = useNavigate();
  const newButton = (fullWidth: boolean) => (
    <Button icon={PLUS} fullWidth={fullWidth} onClick={params.openNew}>
      {SUPPORT_TEXTS.NEW}
    </Button>
  );
  const newPlace = usePrimaryActionPlace({
    isLoading: tickets.first.data === null,
    isEmpty: tickets.items.length === 0,
    hasEmptyAction: true,
  });
  const desktopNew = placePrimaryAction(newButton(false), newPlace);
  const phoneNew = placePrimaryAction(newButton(true), newPlace);
  const tabs = STATUSES.map((id) => ({ id, label: TAB_LABELS[id], count: tickets.counts[id] }));
  const goToTicket = (ticketId: number) =>
    void navigate(getSupportTicketPath(role.supportPath, ticketId), { replace: true });

  return (
    <div className="flex flex-col gap-4 lg:gap-8">
      <Link
        to={role.profilePath}
        className={`-ms-1 inline-flex min-h-11 items-center gap-2 self-start rounded-sm px-1 font-semibold text-accent lg:hidden ${COLOR_TRANSITION_CLASS}`}
      >
        <ArrowLeftIcon size={ICON_SIZE.MEDIUM} weight={ICON_WEIGHT} aria-hidden="true" />
        {SUPPORT_TEXTS.PROFILE}
      </Link>
      <header className="flex flex-wrap items-center justify-between gap-4">
        <PageTitle>{SUPPORT_TEXTS.TITLE}</PageTitle>
        {desktopNew.header === null ? null : (
          <div className="hidden lg:block">{desktopNew.header}</div>
        )}
      </header>
      {phoneNew.header === null ? null : <div className="lg:hidden">{phoneNew.header}</div>}
      <div className="flex flex-col gap-4 lg:gap-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Tabs
            layout="fit"
            tabs={tabs}
            value={params.status}
            onChange={params.setStatus}
            label={SUPPORT_TEXTS.TABS}
            idPrefix={TABS_ID}
          />
          {tickets.items.length > 0 ? (
            <Select<SupportSort>
              label={SUPPORT_TEXTS.SORT}
              labelMode={SELECT_LABEL.HIDDEN}
              icon={isDesktop ? ArrowsDownUpIcon : undefined}
              options={SORT_OPTIONS}
              value={params.sort}
              onChange={params.setSort}
              className="ms-auto min-w-0"
              selectClassName="lg:w-auto lg:field-sizing-content"
            />
          ) : null}
        </div>
        {STATUSES.map((id) => (
          <TabPanel key={id} idPrefix={TABS_ID} id={id} activeId={params.status}>
            <TicketList
              status={id}
              tickets={tickets}
              pageSize={pageSize}
              onPageSizeChange={setPageSize}
              supportPath={role.supportPath}
              newButton={desktopNew.empty}
            />
          </TabPanel>
        ))}
      </div>
      <SupportNewDialog params={params} role={role} onNavigate={goToTicket} />
    </div>
  );
}
