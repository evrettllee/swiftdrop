import { SUPPORT_TICKET_STATUS, type SupportTicketStatus } from '@/shared/staff-api';
import { SUPPORT_TEXTS } from '../config/texts';

export type SupportEmptyStatePropsModel = {
  title: string;
  text: string;
  actionLabel: string;
};

const DESCRIPTIONS_BY_STATUS: Record<SupportTicketStatus, string> = {
  [SUPPORT_TICKET_STATUS.OPEN]: SUPPORT_TEXTS.EMPTY_OPEN,
  [SUPPORT_TICKET_STATUS.CLOSED]: SUPPORT_TEXTS.EMPTY_CLOSED,
};

export function getSupportEmptyStateProps(
  status: SupportTicketStatus,
): SupportEmptyStatePropsModel {
  return {
    title: SUPPORT_TEXTS.EMPTY_TITLE,
    text: DESCRIPTIONS_BY_STATUS[status],
    actionLabel: SUPPORT_TEXTS.NEW,
  };
}
