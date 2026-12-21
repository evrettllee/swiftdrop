import { ChatTextIcon, PhoneIcon } from '@phosphor-icons/react';
import type { ReactNode } from 'react';
import type { CourierOrder } from '@/shared/api';
import { ICON_SIZE, ICON_WEIGHT } from '@/shared/config';
import { buildTelHref, formatPhone, getNameInitials } from '@/shared/lib/format';
import { Button, LinkButton } from '@/shared/ui/button';
import { type QuickViewDetail, UserQuickView } from '@/shared/ui/user-quick-view';
import { ORDER_TEXTS } from '../config/texts';

type SenderQuickViewProps = {
  orderId: number;
  sender: CourierOrder['sender'];
  onOpenChat?: () => void;
  triggerClassName?: string;
  children: ReactNode;
};

export function SenderQuickView({
  orderId,
  sender,
  onOpenChat,
  triggerClassName,
  children,
}: SenderQuickViewProps) {
  const telHref = sender.phone === null ? null : buildTelHref(sender.phone);
  const participantKey = `${orderId}:${sender.name}`;
  const details: QuickViewDetail[] =
    sender.phone === null
      ? []
      : [
          {
            id: 'phone',
            icon: PhoneIcon,
            label: ORDER_TEXTS.PHONE,
            value: formatPhone(sender.phone),
          },
        ];
  const actions =
    telHref === null && onOpenChat === undefined ? undefined : (
      <>
        {telHref === null ? null : (
          <LinkButton
            variant="secondary"
            href={telHref}
            label={ORDER_TEXTS.CALL_SENDER}
            icon={<PhoneIcon size={ICON_SIZE.MEDIUM} weight={ICON_WEIGHT} aria-hidden="true" />}
          >
            {ORDER_TEXTS.CALL}
          </LinkButton>
        )}
        {onOpenChat === undefined ? null : (
          <Button
            variant="secondary"
            onClick={onOpenChat}
            icon={<ChatTextIcon size={ICON_SIZE.MEDIUM} weight={ICON_WEIGHT} aria-hidden="true" />}
          >
            {ORDER_TEXTS.OPEN_CHAT}
          </Button>
        )}
      </>
    );

  return (
    <UserQuickView
      name={sender.name}
      initials={getNameInitials(sender.name)}
      roleLabel={ORDER_TEXTS.CLIENT_ROLE}
      avatarUrl={sender.avatarUrl}
      participantKey={participantKey}
      details={details}
      actions={actions}
      triggerClassName={triggerClassName}
    >
      {children}
    </UserQuickView>
  );
}
