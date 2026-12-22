import { useEffect } from 'react';
import { useUserSettingsStore } from '@/entities/user-setting';
import { usePostDeliveryPromptSync } from '@/features/order-review';
import { useAppSocket } from '@/shared/realtime';
import { APP_ROUTES } from '@/shared/routes';
import { ToastViewport } from '@/shared/ui/toast';
import { bindPostDeliveryPromptToSession } from '../../entrypoint/post-delivery-prompt-session';
import { AccountShell } from '../account-shell/AccountShell';
import { useSupportReplyToast } from '../account-shell/useSupportReplyToast';
import { CLIENT_BOTTOM_NAV_ITEMS, CLIENT_LAYOUT_TEXTS, CLIENT_NAV_ITEMS } from './navigation';

bindPostDeliveryPromptToSession();

export function ClientLayout() {
  useAppSocket();
  usePostDeliveryPromptSync();
  useSupportReplyToast(APP_ROUTES.SUPPORT);
  useEffect(() => {
    void useUserSettingsStore.getState().preloadSilently();
  }, []);

  return (
    <>
      <AccountShell
        homeTo={APP_ROUTES.HOME}
        navLabel={CLIENT_LAYOUT_TEXTS.NAV_LABEL}
        navItems={CLIENT_NAV_ITEMS}
        bottomNavItems={CLIENT_BOTTOM_NAV_ITEMS}
        notificationsTo={APP_ROUTES.NOTIFICATIONS}
        settingsTo={APP_ROUTES.SETTINGS}
        profileTo={APP_ROUTES.PROFILE}
      />
      <ToastViewport />
    </>
  );
}
