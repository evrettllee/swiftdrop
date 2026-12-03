import { useEffect } from 'react';
import { useCourierProfileLoader } from '@/entities/courier';
import { useUserSettingsStore } from '@/entities/user-setting';
import { OrderOffer } from '@/features/order-offer';
import { CourierLocationProvider } from '@/features/courier-location';
import { ActiveOrderChatProvider, useIncomingMessageToast } from '@/features/order-chat';
import { CHAT_SENDER_ROLE } from '@/shared/api';
import { useAppSocket } from '@/shared/realtime';
import { APP_ROUTES } from '@/shared/routes';
import { ToastViewport } from '@/shared/ui/toast';
import { AccountShell } from '../account-shell/AccountShell';
import { useSupportReplyToast } from '../account-shell/useSupportReplyToast';
import { CourierStatusIndicator } from './CourierStatusIndicator';
import { COURIER_BOTTOM_NAV_ITEMS, COURIER_LAYOUT_TEXTS, COURIER_NAV_ITEMS } from './navigation';
import { useActiveOrderRoom } from './useActiveOrderRoom';
import { useActiveOrderSender } from './useActiveOrderSender';

// The frame of every page of the courier; an offer of an order may come on any of them. The socket
// lives while the cabinet is open: leaving it or signing out (the role route unmounts the cabinet)
// closes it.
export function CourierLayout() {
  useAppSocket();
  useCourierProfileLoader();
  useEffect(() => {
    void useUserSettingsStore.getState().preloadSilently();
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
          profileAlsoActiveOn={[APP_ROUTES.COURIER_REVIEWS]}
          headerEnd={<CourierStatusIndicator />}
        />
        <OrderOffer />
        <ToastViewport />
      </ActiveOrderChatProvider>
    </CourierLocationProvider>
  );
}
