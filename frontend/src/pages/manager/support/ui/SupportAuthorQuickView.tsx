import { PhoneIcon } from '@phosphor-icons/react';
import type { ReactNode } from 'react';
import { ICON_SIZE, ICON_WEIGHT } from '@/shared/config';
import { buildTelHref, formatPhone, getNameInitials } from '@/shared/lib/format';
import type { SupportTicket } from '@/shared/support-api';
import { LinkButton } from '@/shared/ui/button';
import { type QuickViewDetail, UserQuickView } from '@/shared/ui/user-quick-view';
import { DIALOG_TEXTS } from '../config/dialog-texts';
import { ROLE_TAGS } from '../config/texts';

type SupportAuthorQuickViewProps = {
  ticket: SupportTicket;
  triggerClassName?: string;
  children: ReactNode;
};

export function SupportAuthorQuickView({
  ticket,
  triggerClassName,
  children,
}: SupportAuthorQuickViewProps) {
  const { author } = ticket;
  const telHref = author.phone === null ? null : buildTelHref(author.phone);
  const details: QuickViewDetail[] =
    author.phone === null
      ? []
      : [
          {
            id: 'phone',
            icon: PhoneIcon,
            label: 'Телефон',
            value: formatPhone(author.phone),
          },
        ];
  const actions =
    telHref === null ? undefined : (
      <LinkButton
        variant="secondary"
        href={telHref}
        label={DIALOG_TEXTS.CALL}
        icon={<PhoneIcon size={ICON_SIZE.MEDIUM} weight={ICON_WEIGHT} aria-hidden="true" />}
      >
        {DIALOG_TEXTS.CALL}
      </LinkButton>
    );

  return (
    <UserQuickView
      name={author.name}
      initials={getNameInitials(author.name)}
      roleLabel={ROLE_TAGS[author.role]}
      avatarUrl={author.avatarUrl}
      participantKey={`ticket:${ticket.id}:author:${author.userId}`}
      details={details}
      actions={actions}
      triggerClassName={triggerClassName}
    >
      {children}
    </UserQuickView>
  );
}
