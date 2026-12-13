import {
  isRefundOrderContext,
  PAYMENT_VIEW,
  PaymentStatusRow,
  type PaymentView,
  resolveRefundPaymentView,
} from '@/entities/order';
import { DeliveryPriceRows, formatDistanceKm, PRICE_TEXTS, PriceTotal } from '@/entities/price';
import { APP_CURRENCY } from '@/shared/config';
import { formatMoney } from '@/shared/lib/format';
import { PAYMENT_STATE, type ManagerOrderDetails } from '@/shared/staff-api';
import { Divider } from '@/shared/ui/divider';
import { Panel } from '@/shared/ui/panel';
import { PriceRow } from '@/shared/ui/price-row';
import { MANAGER_ORDER_TEXTS } from '../config/texts';

type PaymentPanelProps = {
  order: ManagerOrderDetails;
  className?: string;
};

function resolveManagerPaymentView(order: ManagerOrderDetails): PaymentView {
  const { payment } = order;

  if (payment.state === PAYMENT_STATE.REFUNDED) {
    return PAYMENT_VIEW.REFUNDED;
  }

  if (payment.state === PAYMENT_STATE.PAID) {
    return isRefundOrderContext(order.status, payment.refundStatus, payment.refundRequiresReview)
      ? resolveRefundPaymentView(payment.refundStatus, payment.refundRequiresReview)
      : PAYMENT_VIEW.PAID;
  }

  return PAYMENT_VIEW.UNPAID;
}

export function PaymentPanel({ order, className = '' }: PaymentPanelProps) {
  const { payment, pricing } = order;
  const view = resolveManagerPaymentView(order);
  const time =
    view === PAYMENT_VIEW.REFUNDED
      ? payment.refundedAt
      : view === PAYMENT_VIEW.PAID
        ? payment.paidAt
        : null;

  return (
    <Panel title={MANAGER_ORDER_TEXTS.SECTION_PAYMENT} className={className}>
      <PaymentStatusRow view={view} time={time} />
      {payment.refundRequiresReview ? (
        <p className="mt-1 text-caption text-danger">{MANAGER_ORDER_TEXTS.REFUND_REVIEW_HINT}</p>
      ) : null}
      <Divider />
      <dl className="flex flex-col gap-2 text-small">
        <PriceRow label={MANAGER_ORDER_TEXTS.TARIFF} value={pricing.tariffName} />
        <PriceRow label={PRICE_TEXTS.DISTANCE} value={formatDistanceKm(pricing.distanceKm)} />
        {pricing.estimatedMinutes === null ? null : (
          <PriceRow
            label={PRICE_TEXTS.TRAVEL_TIME}
            value={PRICE_TEXTS.travelTime(pricing.estimatedMinutes)}
          />
        )}
        <DeliveryPriceRows
          price={pricing.price}
          coefficient={pricing.coefficient}
          currency={APP_CURRENCY}
        />
      </dl>
      <Divider />
      <PriceTotal value={formatMoney(pricing.price, APP_CURRENCY)} />
    </Panel>
  );
}
