import { memo, type ReactNode } from 'react';
import { VEHICLE_TYPE_META } from '@/entities/courier';
import {
  Chat,
  ChatCallLink,
  ChatDrawer,
  type ChatPerson,
  ChatScreen,
  type OrderChat as OrderChatModel,
  type OrderChatView,
} from '@/features/order-chat';
import type { ClientOrderCourier } from '@/shared/api';
import { getNameInitials } from '@/shared/lib/format';
import { ORDER_COURIER_TEXTS } from '../config/tracking';
import { CourierQuickView } from './CourierQuickView';

type OrderChatProps = {
  orderId: number;
  chat: OrderChatModel;
  courier: NonNullable<ClientOrderCourier['courier']>;
  view: OrderChatView;
  isCourierChanging: boolean;
};

function toPerson(courier: OrderChatProps['courier']): ChatPerson {
  const vehicle = courier.vehicle;
  const details = [
    ORDER_COURIER_TEXTS.COURIER_ROLE,
    vehicle === null ? '' : VEHICLE_TYPE_META[vehicle.type].label.toLowerCase(),
    vehicle?.licensePlate ?? '',
  ].filter((part) => part !== '');

  return {
    initials: getNameInitials(courier.name),
    name: courier.name,
    details: details.join(ORDER_COURIER_TEXTS.VEHICLE_SEPARATOR),
    avatarUrl: courier.avatarUrl,
  };
}

export const OrderChat = memo(function OrderChat({
  orderId,
  chat,
  courier,
  view,
  isCourierChanging,
}: OrderChatProps) {
  const person = toPerson(courier);
  const label = ORDER_COURIER_TEXTS.chatWith(courier.name);
  const call =
    courier.phone === undefined ? null : (
      <ChatCallLink phone={courier.phone} label={ORDER_COURIER_TEXTS.CALL} />
    );
  const renderPerson = (content: ReactNode) => (
    <CourierQuickView
      orderId={orderId}
      courier={courier}
      triggerClassName="-m-1 flex min-w-0 items-center p-1"
    >
      {content}
    </CourierQuickView>
  );
  const body = (
    <Chat chat={chat}>
      <Chat.Messages />
      {isCourierChanging ? <Chat.ClosedNote text={ORDER_COURIER_TEXTS.CHANGED_IN_CHAT} /> : null}
      {!isCourierChanging && chat.isLoaded && chat.canSend ? (
        <Chat.Footer>
          <Chat.QuickReplies replies={ORDER_COURIER_TEXTS.QUICK_REPLIES} />
          <Chat.Composer label={ORDER_COURIER_TEXTS.MESSAGE_LABEL} autoFocus={view.isDrawerOpen} />
        </Chat.Footer>
      ) : null}
      {!isCourierChanging && chat.isLoaded && !chat.canSend ? <Chat.ClosedNote /> : null}
    </Chat>
  );

  return view.isDrawerOpen ? (
    <ChatDrawer
      id={view.chatId}
      label={label}
      person={person}
      renderPerson={renderPerson}
      call={call}
      onClose={view.closeChat}
    >
      {body}
    </ChatDrawer>
  ) : (
    <ChatScreen
      id={view.chatId}
      label={label}
      person={person}
      renderPerson={renderPerson}
      call={call}
      onBack={view.closeChat}
    >
      {body}
    </ChatScreen>
  );
});
