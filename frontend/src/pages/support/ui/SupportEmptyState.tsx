import { ChatsCircleIcon } from '@phosphor-icons/react';
import type { ReactNode } from 'react';
import type { SupportTicketStatus } from '@/shared/staff-api';
import { EmptyState } from '@/shared/ui/empty-state';
import { getSupportEmptyStateProps } from '../lib/empty-state';

type SupportEmptyStateProps = {
  status: SupportTicketStatus;
  action: ReactNode;
};

export function SupportEmptyState({ status, action }: SupportEmptyStateProps): ReactNode {
  const { title, text } = getSupportEmptyStateProps(status);

  return (
    <EmptyState icon={ChatsCircleIcon} title={title} text={text}>
      {action}
    </EmptyState>
  );
}
