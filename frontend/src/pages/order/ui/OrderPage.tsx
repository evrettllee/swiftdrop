import { MagnifyingGlassIcon, WarningCircleIcon } from '@phosphor-icons/react';
import { useLocation, useParams } from 'react-router';
import {
  ORDER_SEARCHING_STATUSES,
  readOrderPriceChangeNotice,
  useExpiredOrderRefresh,
} from '@/entities/order';
import { ORDER_STATUS } from '@/shared/api';
import { LIST_STATUS } from '@/shared/config';
import { APP_ROUTES, ORDER_ID_PARAM, parsePositiveRouteId } from '@/shared/routes';
import { Button, LinkButton } from '@/shared/ui/button';
import { EmptyState } from '@/shared/ui/empty-state';
import { ContentLoader } from '@/shared/ui/page-loader';
import { ORDER_DETAILS_TEXTS } from '../config/texts';
import { useOrderCourier } from '../model/useOrderCourier';
import { useOrderDetails } from '../model/useOrderDetails';
import { useOrderLive } from '../model/useOrderLive';
import { usePaymentReturn } from '../model/usePaymentReturn';
import { OrderContent } from './OrderContent';

function OrderNotFound() {
  return (
    <EmptyState
      icon={MagnifyingGlassIcon}
      title={ORDER_DETAILS_TEXTS.NOT_FOUND_TITLE}
      text={ORDER_DETAILS_TEXTS.NOT_FOUND_TEXT}
    >
      <LinkButton variant="secondary" to={APP_ROUTES.ORDERS}>
        {ORDER_DETAILS_TEXTS.BACK_TO_ORDERS}
      </LinkButton>
    </EmptyState>
  );
}

function OrderDetailsScreen({ orderId }: { orderId: number }) {
  const location = useLocation();
  const details = useOrderDetails(orderId);
  const paymentReturn = usePaymentReturn(details.order, details.reload);
  const status = details.order?.status ?? null;
  const isModerating = status === ORDER_STATUS.AWAITING_CONFIRMATION;
  const isSearching = status !== null && ORDER_SEARCHING_STATUSES.includes(status);
  const expiresAt = isModerating
    ? (details.order?.confirmationExpiresAt ?? null)
    : isSearching
      ? (details.order?.assignmentExpiresAt ?? null)
      : null;
  useExpiredOrderRefresh(expiresAt, expiresAt, isModerating || isSearching, details.refresh);
  const { courier, deliveryCode, refresh: refreshCourier } = useOrderCourier(orderId, status);
  const refreshReviewContext = () => {
    details.refresh();
    refreshCourier();
  };
  const live = useOrderLive(orderId, {
    order: details.order,
    courier,
    refresh: details.refresh,
    refreshCourier,
  });

  if (details.order !== null) {
    const priceChange = readOrderPriceChangeNotice(location.state, details.order);

    return (
      <OrderContent
        key={details.order.orderId}
        order={details.order}
        courier={courier}
        deliveryCode={deliveryCode}
        paymentReturn={paymentReturn}
        priceChange={priceChange}
        live={live}
        onReload={details.reload}
        onReviewSubmitted={refreshReviewContext}
      />
    );
  }

  if (details.status === LIST_STATUS.LOADING) {
    return <ContentLoader />;
  }

  if (details.isNotFound) {
    return <OrderNotFound />;
  }

  return (
    <EmptyState
      icon={WarningCircleIcon}
      title={ORDER_DETAILS_TEXTS.LOAD_FAILED_TITLE}
      text={details.message ?? ORDER_DETAILS_TEXTS.LOAD_FAILED}
    >
      <Button variant="secondary" onClick={details.reload}>
        {ORDER_DETAILS_TEXTS.RETRY}
      </Button>
    </EmptyState>
  );
}

export function OrderPage() {
  const params = useParams();
  const orderId = parsePositiveRouteId(params[ORDER_ID_PARAM]);

  return orderId === null ? (
    <OrderNotFound />
  ) : (
    <OrderDetailsScreen key={orderId} orderId={orderId} />
  );
}
