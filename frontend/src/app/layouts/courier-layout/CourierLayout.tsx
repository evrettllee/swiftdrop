import { useEffect } from 'react';
import {
  CourierSidebarRating,
  refreshCourierProfile,
  useCourierProfileLoader,
} from '@/entities/courier';
import { useUserSettingsStore } from '@/entities/user-setting';
import { CourierLocationProvider } from '@/features/courier-location';
import { ActiveOrderChatProvider, useIncomingMessageToast } from '@/features/order-chat';
import { OrderOffer } from '@/features/order-offer';
import { CHAT_SENDER_ROLE } from '@/shared/api';
import { NOTIFICATION_EVENT_TYPE } from '@/shared/config';
import { onTypedSocketEvent, SOCKET_EVENTS, useAppSocket } from '@/shared/realtime';
import { APP_ROUTES } from '@/shared/routes';
import { ToastViewport } from '@/shared/ui/toast';
import { AccountShell } from '../account-shell/AccountShell';
import { useSupportReplyToast } from '../account-shell/useSupportReplyToast';
import { bindCourierSessionCleanup } from '../../entrypoint/courier-session';
import { CourierStatusIndicator } from './CourierStatusIndicator';
import { COURIER_BOTTOM_NAV_ITEMS, COURIER_LAYOUT_TEXTS, COURIER_NAV_ITEMS } from './navigation';
import { useActiveOrderRoom } from './useActiveOrderRoom';
import { useActiveOrderSender } from './useActiveOrderSender';
import { useCourierAutoOfflineSync } from './useCourierAutoOfflineSync';

bindCourierSessionCleanup();

export function CourierLayout() {
  useAppSocket();
  useCourierProfileLoader();
  useCourierAutoOfflineSync();
  useEffect(() => {
    void useUserSettingsStore.getState().preloadSilently();
  }, []);
  useEffect(() => {
    return onTypedSocketEvent(SOCKET_EVENTS.NOTIFICATION_NEW, ({ notification }) => {
      if (notification.eventType === NOTIFICATION_EVENT_TYPE.REVIEW_RECEIVED) {
        void refreshCourierProfile();
      }
    });
  }, []);
  useSupportReplyToast(APP_ROUTES.COURIER_SUPPORT);
  const { activeOrderId, joins } = useActiveOrderRoom();
  const senderName = useActiveOrderSender(activeOrderId);
  useIncomingMessageToast({
    orderId: activeOrderId,
    ownRole: CHAT_SENDER_ROLE.COURIER,
    senderName: senderName ?? COURIER_LAYOUT_TEXTS.SENDER,
    chatPath: APP_ROUTES.COURIER_WORK,
  });

  return (
    <CourierLocationProvider>
      <ActiveOrderChatProvider
        orderId={activeOrderId}
        ownRole={CHAT_SENDER_ROLE.COURIER}
        reloadToken={joins}
      >
        <AccountShell
          homeTo={APP_ROUTES.COURIER_WORK}
          navLabel={COURIER_LAYOUT_TEXTS.NAV_LABEL}
          navItems={COURIER_NAV_ITEMS}
          bottomNavItems={COURIER_BOTTOM_NAV_ITEMS}
          notificationsTo={APP_ROUTES.COURIER_NOTIFICATIONS}
          settingsTo={APP_ROUTES.COURIER_SETTINGS}
          profileTo={APP_ROUTES.COURIER_PROFILE}
          profileMeta={<CourierSidebarRating />}
          headerEnd={<CourierStatusIndicator />}
        />
        <OrderOffer />
        <ToastViewport />
      </ActiveOrderChatProvider>
    </CourierLocationProvider>
  );
}
