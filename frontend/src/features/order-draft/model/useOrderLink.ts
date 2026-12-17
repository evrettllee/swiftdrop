import { APP_ROUTES } from '@/shared/routes';
import { ROLE, useAuthStore } from '@/shared/session';
import type { OrderDraftData } from './order-draft';
import { saveOrderDraft } from './order-draft-store';

export function useOrderLink(guestRoute: string = APP_ROUTES.AUTH) {
  const isClient = useAuthStore((state) => state.user?.role === ROLE.CLIENT);

  function startOrder(data?: OrderDraftData): void {
    saveOrderDraft(data, { pendingCheckout: !isClient });
  }

  return { to: isClient ? APP_ROUTES.ORDER_NEW : guestRoute, startOrder };
}
