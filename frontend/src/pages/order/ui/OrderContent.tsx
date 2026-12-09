import { useCallback, useEffect, useState } from 'react';
import { OrderHeader } from '@/entities/order';
import { useIncomingMessageToast, useOrderChatView } from '@/features/order-chat';
import { setOrderPagePromptContext } from '@/features/order-review';
import {
  CHAT_SENDER_ROLE,
  type ClientOrderCourier,
  ORDER_STATUS,
  type OrderDetails,
} from '@/shared/api';
import { MAIN_COLUMN_CLASS, SIDE_COLUMN_CLASS, SIDE_COLUMN_LAYOUT_CLASS } from '@/shared/config';
import { getOrderPath } from '@/shared/routes';
import { Divider } from '@/shared/ui/divider';
import type { OrderLive } from '../model/useOrderLive';
import { CancelOrderDialog } from './CancelOrderDialog';
import { OrderChat } from './OrderChat';
import { OrderCourier } from './OrderCourier';
import { OrderDeliveryCode } from './OrderDeliveryCode';
import { OrderPaymentPanel } from './OrderPaymentPanel';
import { OrderProgress } from './OrderProgress';
import { OrderRecipient } from './OrderRecipient';
import { OrderReviewSection } from './OrderReviewSection';
import { OrderRoute } from './OrderRoute';
import { OrderStatusLine } from './OrderStatusLine';

type OrderContentProps = {
  order: OrderDetails;
  courier: ClientOrderCourier['courier'];
  deliveryCode: string | null;
  paymentReturn: { isChecking: boolean; isFailed: boolean };
  live: OrderLive;
  onReload: () => void;
  onReviewSubmitted: () => void;
};

function useOrderPagePromptContext(
  order: OrderDetails,
  courier: ClientOrderCourier['courier'],
  isChatScreenOpen: boolean,
): void {
  useEffect(() => {
    setOrderPagePromptContext({
      orderId: order.orderId,
      isDelivered: order.status === ORDER_STATUS.DELIVERED,
      hasReview: order.review !== null,
      isChatScreenOpen: courier !== null && isChatScreenOpen,
    });

    return () => {
      setOrderPagePromptContext(null);
    };
  }, [order.orderId, order.status, order.review, courier, isChatScreenOpen]);
}

export function OrderContent({
  order,
  courier,
  deliveryCode,
  paymentReturn,
  live,
  onReload,
  onReviewSubmitted,
}: OrderContentProps) {
  const [isCancelOpen, setIsCancelOpen] = useState(false);
  const chatView = useOrderChatView(courier !== null);
  useIncomingMessageToast({
    orderId: courier === null ? null : order.orderId,
    ownRole: CHAT_SENDER_ROLE.CLIENT,
    senderName: courier?.name ?? '',
    chatPath: getOrderPath(order.orderId),
  });

  const chatProps = { chat: live.chat, view: chatView, isCourierChanging: live.isCourierChanging };
  const openCancel = useCallback(() => setIsCancelOpen(true), []);
  const closeCancel = useCallback(() => setIsCancelOpen(false), []);
  const handleCancelled = useCallback(() => {
    setIsCancelOpen(false);
    onReload();
  }, [onReload]);
  useOrderPagePromptContext(order, courier, chatView.isScreenOpen);
  if (courier !== null && chatView.isScreenOpen) {
    return <OrderChat {...chatProps} courier={courier} />;
  }

  return (
    <div className="flex flex-col gap-6 lg:gap-8">
      <OrderHeader orderId={order.orderId} status={order.status} createdAt={order.createdAt} />
      <div className={SIDE_COLUMN_LAYOUT_CLASS}>
        <div className={`contents lg:flex lg:flex-col lg:gap-8 ${MAIN_COLUMN_CLASS}`}>
          <OrderStatusLine order={order} paymentReturn={paymentReturn} tracking={live.tracking} />
          <OrderReviewSection order={order} onReviewSubmitted={onReviewSubmitted} />
          <OrderRoute
            order={order}
            tracking={live.tracking}
            routeReloadToken={live.routeReloadToken}
            vehicleType={courier?.vehicle?.type ?? null}
          />
          {courier === null ? null : (
            <>
              <Divider />
              <OrderCourier
                courier={courier}
                unreadCount={live.chat.unreadCount}
                chatButtonRef={chatView.chatButtonRef}
                isChatOpen={chatView.isOpen}
                chatId={chatView.chatId}
                onChatToggle={chatView.isOpen ? chatView.closeChat : chatView.openChat}
              />
            </>
          )}
          <Divider />
          <OrderProgress order={order} />
          <Divider />
          <OrderRecipient order={order} />
        </div>
        <div className={`contents lg:flex lg:flex-col lg:gap-6 ${SIDE_COLUMN_CLASS}`}>
          {deliveryCode === null ? null : <OrderDeliveryCode code={deliveryCode} />}
          <OrderPaymentPanel
            order={order}
            isPayFailed={paymentReturn.isFailed}
            onCancel={openCancel}
          />
        </div>
      </div>
      <CancelOrderDialog
        order={order}
        isOpen={isCancelOpen}
        onClose={closeCancel}
        onCancelled={handleCancelled}
      />
      {courier !== null && chatView.isDrawerOpen ? (
        <OrderChat {...chatProps} courier={courier} />
      ) : null}
    </div>
  );
}
