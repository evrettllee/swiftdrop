import { memo, useId } from 'react';
import { type OrderPriceChangeNotice, PaymentStatusRow } from '@/entities/order';
import { OrderSupportEntry } from '@/features/order-support-entry';
import { DeliveryPriceRows, formatDistanceKm, PRICE_TEXTS, PriceTotal } from '@/entities/price';
import type { OrderDetails } from '@/shared/api';
import { formatMoney } from '@/shared/lib/format';
import { APP_ROUTES } from '@/shared/routes';
import { Divider } from '@/shared/ui/divider';
import { InlineAlert } from '@/shared/ui/inline-alert';
import { PriceRow } from '@/shared/ui/price-row';
import { PAYMENT_TEXTS } from '../config/texts';
import { getPaymentTime, getPaymentView, getTravelMinutes } from '../lib/payment';
import { OrderPaymentActions } from './OrderPaymentActions';
import { RepeatOrderAction } from './RepeatOrderAction';

type OrderPaymentPanelProps = {
  order: OrderDetails;
  // The last payment attempt did not go through: the pay button offers to try again.
  isPayFailed: boolean;
  priceChange: OrderPriceChangeNotice | null;
  // Opens the cancel dialog; the button is hidden until it is given.
  onCancel?: () => void;
};

export const OrderPaymentPanel = memo(function OrderPaymentPanel({
  order,
  isPayFailed,
  priceChange,
  onCancel,
}: OrderPaymentPanelProps) {
  const headingId = useId();
  const minutes = getTravelMinutes(order);
  const total = formatMoney(order.price, order.currency);
  const paymentView = getPaymentView(order);

  return (
    <aside
      aria-labelledby={headingId}
      className="flex flex-col gap-4 rounded-xl bg-surface p-4 shadow-md lg:p-6 dark:border dark:border-border"
    >
      <h2 id={headingId} className="text-heading-sm font-semibold text-balance">
        {PAYMENT_TEXTS.SECTION}
      </h2>
      <PaymentStatusRow view={paymentView} time={getPaymentTime(order, paymentView)} />
      <Divider />
      {priceChange === null ? null : (
        <InlineAlert variant="warning" title={PAYMENT_TEXTS.PRICE_CHANGED_TITLE}>
          {PAYMENT_TEXTS.priceChangedBody(
            formatMoney(priceChange.previousPrice, priceChange.currency),
            total,
          )}
        </InlineAlert>
      )}
      <dl className="flex flex-col gap-2 text-small">
        <PriceRow label={PRICE_TEXTS.DISTANCE} value={formatDistanceKm(order.distanceKm)} />
        {minutes === null ? null : (
          <PriceRow label={PRICE_TEXTS.TRAVEL_TIME} value={PRICE_TEXTS.travelTime(minutes)} />
        )}
        <DeliveryPriceRows
          price={order.price}
          coefficient={order.priceCoefficient}
          currency={order.currency}
        />
      </dl>
      <Divider />
      <PriceTotal value={total} />
      <OrderPaymentActions
        order={order}
        total={total}
        isPayFailed={isPayFailed}
        onCancel={onCancel}
      />
      <RepeatOrderAction order={order} />
      <Divider />
      <OrderSupportEntry
        orderId={order.orderId}
        ticket={order.supportTicket}
        supportPath={APP_ROUTES.SUPPORT}
        placement="center"
      />
    </aside>
  );
});
