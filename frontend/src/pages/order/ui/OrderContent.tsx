import { useCallback, useEffect, useState } from 'react';
import { OrderHeader, type OrderPriceChangeNotice } from '@/entities/order';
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
  priceChange: OrderPriceChangeNotice | null;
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

function useOrderCancelModal(onReload: () => void) {
  const [isCancelOpen, setIsCancelOpen] = useState(false);
  const openCancel = useCallback(() => setIsCancelOpen(true), []);
  const closeCancel = useCallback(() => setIsCancelOpen(false), []);
  const handleCancelled = useCallback(() => {
    setIsCancelOpen(false);
    onReload();
  }, [onReload]);

  return { isCancelOpen, openCancel, closeCancel, handleCancelled };
}

export function OrderContent(props: OrderContentProps) {
  const { order, courier, deliveryCode, paymentReturn, priceChange, live } = props;
  const { isCancelOpen, openCancel, closeCancel, handleCancelled } = useOrderCancelModal(
    props.onReload,
  );
  const chatView = useOrderChatView(courier !== null);
  useIncomingMessageToast({
    orderId: courier === null ? null : order.orderId,
    ownRole: CHAT_SENDER_ROLE.CLIENT,
    senderName: courier?.name ?? '',
    chatPath: getOrderPath(order.orderId),
  });
  const chatProps = {
    orderId: order.orderId,
    chat: live.chat,
    view: chatView,
    isCourierChanging: live.isCourierChanging,
  };
  useOrderPagePromptContext(order, courier, chatView.isScreenOpen);
  if (courier !== null && chatView.isScreenOpen) {
    return <OrderChat {...chatProps} courier={courier} />;
  }
  const courierProps = {
    orderId: order.orderId,
    unreadCount: live.chat.unreadCount,
    chatButtonRef: chatView.chatButtonRef,
    isChatOpen: chatView.isOpen,
    chatId: chatView.chatId,
    onChatToggle: chatView.isOpen ? chatView.closeChat : chatView.openChat,
  };

  return (
    <div className="flex flex-col gap-6 lg:gap-8">
      <OrderHeader orderId={order.orderId} status={order.status} createdAt={order.createdAt} />
      <div className={SIDE_COLUMN_LAYOUT_CLASS}>
        <div className={`contents lg:flex lg:flex-col lg:gap-8 ${MAIN_COLUMN_CLASS}`}>
          <OrderStatusLine order={order} paymentReturn={paymentReturn} tracking={live.tracking} />
          <OrderReviewSection order={order} onReviewSubmitted={props.onReviewSubmitted} />
          <OrderRoute
            order={order}
            tracking={live.tracking}
            routeReloadToken={live.routeReloadToken}
            vehicleType={courier?.vehicle?.type ?? null}
          />
          {courier === null ? null : (
            <>
              <Divider />
              <OrderCourier {...courierProps} courier={courier} />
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
            priceChange={priceChange}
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
