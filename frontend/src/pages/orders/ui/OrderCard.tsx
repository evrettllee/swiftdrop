import {
  ArrowRightIcon,
  CaretRightIcon,
  CheckCircleIcon,
  MapPinIcon,
  StarIcon,
} from '@phosphor-icons/react';
import { Link } from 'react-router';
import { formatOrderNumber, formatShortAddress, OrderStatusBadge } from '@/entities/order';
import { ORDER_REVIEW_TEXTS } from '@/features/order-review';
import { ORDER_STATUS, type OrderListItem } from '@/shared/api';
import { COLOR_TRANSITION_CLASS, ICON_SIZE, ICON_WEIGHT } from '@/shared/config';
import { formatMoney, formatShortDateTime } from '@/shared/lib/format';
import { getOrderPath } from '@/shared/routes';
import { Button } from '@/shared/ui/button';
import { ORDER_CARD_LINK_CLASS, ORDER_CARD_SHELL_CLASS } from '../config/card';
import { ORDERS_TEXTS } from '../config/texts';

const PIN = (
  <MapPinIcon
    size={ICON_SIZE.SMALL}
    weight={ICON_WEIGHT}
    aria-hidden="true"
    className="shrink-0 text-fg-secondary"
  />
);

type OrderCardProps = {
  order: OrderListItem;
  onRateOrder: (orderId: number) => void;
};

function OrderCardReviewRow({
  orderId,
  hasReview,
  onRateOrder,
}: {
  orderId: number;
  hasReview: boolean;
  onRateOrder: (orderId: number) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-3 border-t border-border pt-2">
      {hasReview ? (
        <span className="inline-flex items-center gap-1.5 text-small text-fg-secondary">
          <CheckCircleIcon
            size={ICON_SIZE.SMALL}
            weight={ICON_WEIGHT}
            aria-hidden="true"
            className="shrink-0 text-success"
          />
          {ORDER_REVIEW_TEXTS.RATED_BADGE}
        </span>
      ) : (
        <Button
          variant="text"
          size="compact"
          icon={
            <StarIcon
              size={ICON_SIZE.SMALL}
              weight={ICON_WEIGHT}
              aria-hidden="true"
              className="text-star"
            />
          }
          onClick={() => onRateOrder(orderId)}
        >
          {ORDER_REVIEW_TEXTS.RATE_ACTION}
        </Button>
      )}
    </div>
  );
}

export function OrderCard({ order, onRateOrder }: OrderCardProps) {
  const pickup = formatShortAddress(order.pickup);
  const delivery = formatShortAddress(order.delivery);

  return (
    <article
      className={`${ORDER_CARD_SHELL_CLASS} has-[a:hover]:bg-surface-muted ${COLOR_TRANSITION_CLASS}`}
    >
      <Link to={getOrderPath(order.orderId)} className={ORDER_CARD_LINK_CLASS}>
        <div className="self-start [grid-area:no] lg:self-center">
          <h3 className="text-heading-sm font-semibold tabular-nums">
            {formatOrderNumber(order.orderId)}
          </h3>
          <p className="text-caption text-fg-secondary tabular-nums">
            {formatShortDateTime(order.createdAt)}
          </p>
        </div>
        <div className="flex min-w-0 flex-col gap-1 text-small [grid-area:rt] lg:flex-row lg:items-center lg:gap-2">
          <span className="flex min-w-0 items-center gap-1 lg:contents">
            {PIN}
            <span className="truncate" title={pickup}>
              {pickup}
            </span>
          </span>
          <ArrowRightIcon
            size={ICON_SIZE.SMALL}
            weight={ICON_WEIGHT}
            aria-hidden="true"
            className="hidden shrink-0 text-fg-secondary lg:block"
          />
          <span className="flex min-w-0 items-center gap-1 lg:contents">
            {PIN}
            <span className="truncate" title={delivery}>
              {delivery}
            </span>
          </span>
        </div>
        <p
          className={`hidden truncate text-small [grid-area:cr] lg:block ${order.courier === null ? 'text-fg-secondary' : ''}`}
        >
          {order.courier?.name ?? ORDERS_TEXTS.COURIER_NOT_ASSIGNED}
        </p>
        <p className="font-semibold whitespace-nowrap tabular-nums [grid-area:sum] lg:text-end">
          {formatMoney(order.price, order.currency)}
        </p>
        <div className="self-start justify-self-end [grid-area:st] lg:self-center lg:justify-self-start">
          <OrderStatusBadge status={order.status} />
        </div>
        <CaretRightIcon
          size={ICON_SIZE.MEDIUM}
          weight={ICON_WEIGHT}
          aria-hidden="true"
          className="justify-self-end text-fg-secondary [grid-area:chev]"
        />
      </Link>
      {order.status === ORDER_STATUS.DELIVERED ? (
        <OrderCardReviewRow
          orderId={order.orderId}
          hasReview={order.hasReview}
          onRateOrder={onRateOrder}
        />
      ) : null}
    </article>
  );
}
