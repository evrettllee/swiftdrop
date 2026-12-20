import { ChatTextIcon, PhoneIcon } from '@phosphor-icons/react';
import { type Ref, useId } from 'react';
import {
  CourierRatingBadge,
  formatCourierVehicle,
  formatCourierVehicleShort,
} from '@/entities/courier';
import type { ClientOrderCourier } from '@/shared/api';
import { ICON_SIZE, ICON_WEIGHT } from '@/shared/config';
import { buildTelHref, getNameInitials } from '@/shared/lib/format';
import { Avatar } from '@/shared/ui/avatar';
import { CountBadge } from '@/shared/ui/badge';
import { OutlineIconButton, OutlineIconLink } from '@/shared/ui/icon-button';
import { Section } from '@/shared/ui/section';
import { TruncatedText } from '@/shared/ui/truncated-text';
import { ORDER_COURIER_TEXTS } from '../config/tracking';
import { CourierQuickView } from './CourierQuickView';

type OrderCourierProps = {
  orderId: number;
  courier: NonNullable<ClientOrderCourier['courier']>;
  unreadCount: number;
  chatButtonRef: Ref<HTMLButtonElement>;
  isChatOpen: boolean;
  chatId: string;
  onChatToggle: () => void;
};

export function OrderCourier({
  orderId,
  courier,
  unreadCount,
  chatButtonRef,
  isChatOpen,
  chatId,
  onChatToggle,
}: OrderCourierProps) {
  const unreadId = useId();
  const vehicle = courier.vehicle === null ? null : formatCourierVehicle(courier.vehicle);
  const shortVehicle = courier.vehicle === null ? null : formatCourierVehicleShort(courier.vehicle);
  const telHref = courier.phone === undefined ? null : buildTelHref(courier.phone);

  return (
    <Section title={ORDER_COURIER_TEXTS.SECTION}>
      <div className="flex items-center gap-3">
        <CourierQuickView
          orderId={orderId}
          courier={courier}
          onOpenChat={isChatOpen ? undefined : onChatToggle}
          triggerClassName="-m-1 flex min-w-0 flex-1 items-center gap-3 p-1"
        >
          <Avatar
            key={courier.avatarUrl ?? 'initials'}
            initials={getNameInitials(courier.name)}
            src={courier.avatarUrl}
          />
          <span className="flex min-w-0 flex-1 flex-col gap-0.5 text-start">
            <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <TruncatedText text={courier.name} className="font-medium text-fg" />
              <CourierRatingBadge
                ratingAverage={courier.ratingAverage}
                ratingCount={courier.ratingCount}
              />
            </span>
            {vehicle === null ? null : (
              <>
                <TruncatedText
                  text={vehicle}
                  className="hidden text-small text-fg-secondary tabular-nums lg:block"
                />
                {shortVehicle === null ? null : (
                  <TruncatedText
                    text={shortVehicle}
                    className="text-small text-fg-secondary tabular-nums lg:hidden"
                  />
                )}
              </>
            )}
          </span>
        </CourierQuickView>
        {telHref === null ? null : (
          <OutlineIconLink href={telHref} aria-label={ORDER_COURIER_TEXTS.CALL}>
            <PhoneIcon size={ICON_SIZE.MEDIUM} weight={ICON_WEIGHT} aria-hidden="true" />
          </OutlineIconLink>
        )}
        <OutlineIconButton
          ref={chatButtonRef}
          aria-label={ORDER_COURIER_TEXTS.CHAT}
          aria-describedby={unreadCount > 0 ? unreadId : undefined}
          aria-expanded={isChatOpen}
          aria-controls={isChatOpen ? chatId : undefined}
          onClick={onChatToggle}
        >
          <ChatTextIcon size={ICON_SIZE.MEDIUM} weight={ICON_WEIGHT} aria-hidden="true" />
          <CountBadge count={unreadCount} />
        </OutlineIconButton>
        {unreadCount > 0 ? (
          <span id={unreadId} className="sr-only">
            {ORDER_COURIER_TEXTS.chatUnread(unreadCount)}
          </span>
        ) : null}
      </div>
    </Section>
  );
}
