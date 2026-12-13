import { useEffect } from 'react';
import type { SupportTicket } from '@/shared/support-api';
import { useTicket } from '../model/useTicket';
import { TicketPanel } from './TicketPanel';
import { TicketScreen } from './TicketScreen';

type TicketDialogProps = {
  ticketId: number;
  isDesktop: boolean;
  onTicketClosed: (ticketId: number) => void;
  onTicketSynced: (ticket: SupportTicket) => void;
  onBack: () => void;
};

export function TicketDialog({
  ticketId,
  isDesktop,
  onTicketClosed,
  onTicketSynced,
  onBack,
}: TicketDialogProps) {
  const model = useTicket(ticketId, onTicketClosed);

  useEffect(() => {
    if (model.ticket !== null) {
      onTicketSynced(model.ticket);
    }
  }, [model.ticket, onTicketSynced]);

  return isDesktop ? <TicketPanel model={model} /> : <TicketScreen model={model} onBack={onBack} />;
}
