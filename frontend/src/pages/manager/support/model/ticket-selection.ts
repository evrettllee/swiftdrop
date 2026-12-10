import { calendarToday } from '@/shared/lib/calendar';
import { SUPPORT_TICKET_STATUS } from '@/shared/staff-api';
import {
  SUPPORT_VIEW,
  type SupportTicket,
  type SupportTicketItem,
  type SupportTicketsPage,
  type SupportView,
} from '@/shared/support-api';
import type { SupportParams } from '../config/params';
import { filtersPeriod, searchOf } from './support-filters';

export function supportFilterSignature(values: SupportParams): string {
  const period = filtersPeriod(values);

  return JSON.stringify({
    view: values.view,
    role: values.role,
    topic: [...values.topic].sort(),
    from: period.from,
    to: period.to,
    q: searchOf(values.q),
  });
}

export function ticketMatchesView(
  status: SupportTicketItem['status'],
  awaitingStaff: boolean,
  view: SupportView,
): boolean {
  if (view === SUPPORT_VIEW.CLOSED) {
    return status === SUPPORT_TICKET_STATUS.CLOSED;
  }

  if (status !== SUPPORT_TICKET_STATUS.OPEN) {
    return false;
  }

  return view === SUPPORT_VIEW.AWAITING ? awaitingStaff : true;
}

export function ticketMatchesStructuredFilters(
  ticket: Pick<SupportTicketItem, 'status' | 'awaitingStaff' | 'author' | 'topic' | 'createdAt'>,
  values: SupportParams,
): boolean {
  if (!ticketMatchesView(ticket.status, ticket.awaitingStaff, values.view)) {
    return false;
  }

  if (values.role !== null && ticket.author.role !== values.role) {
    return false;
  }

  if (values.topic.length > 0 && !values.topic.some((topic) => topic === ticket.topic)) {
    return false;
  }

  const period = filtersPeriod(values);
  const createdDate = calendarToday(ticket.createdAt);

  if (period.from !== null && createdDate < period.from) {
    return false;
  }

  if (period.to !== null && createdDate > period.to) {
    return false;
  }

  return true;
}

export type ReconciliationInput = {
  selectedId: number | null;
  values: SupportParams;
  listData: SupportTicketsPage | null;
  listLoading: boolean;
  listError: string | null;
  selectedTicket: SupportTicket | null;
  isPinnedDirectLink: boolean;
};

export function shouldClearSelectedTicket(input: ReconciliationInput): boolean {
  if (
    input.selectedId === null ||
    input.listLoading ||
    input.listError !== null ||
    input.listData === null
  ) {
    return false;
  }

  const inCurrentPage = input.listData.items.some((item) => item.id === input.selectedId);
  if (inCurrentPage) {
    return false;
  }

  if (input.isPinnedDirectLink) {
    return false;
  }

  if (input.listData.total === 0) {
    return true;
  }

  const isSingleCompletePage = input.listData.total <= input.listData.items.length;
  if (isSingleCompletePage) {
    return true;
  }

  if (
    input.selectedTicket !== null &&
    input.selectedTicket.id === input.selectedId &&
    !ticketMatchesStructuredFilters(input.selectedTicket, input.values)
  ) {
    return true;
  }

  return false;
}
