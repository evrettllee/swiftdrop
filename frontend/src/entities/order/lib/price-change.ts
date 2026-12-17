import { z } from 'zod';
import { ORDER_STATUS, type OrderDetails, PAYMENT_STATUS } from '@/shared/api';
import { isSameMoneyAmount } from '@/shared/lib/format';

export type OrderPriceChangeNotice = {
  previousPrice: number;
  currentPrice: number;
  currency: string;
};

type OrderPriceChangeTarget = Pick<
  OrderDetails,
  'orderId' | 'status' | 'price' | 'currency' | 'payment'
>;

const orderPriceChangeSchema = z.object({
  orderId: z.number(),
  previousPrice: z.number(),
  currentPrice: z.number(),
  currency: z.string(),
});

const orderLocationStateSchema = z.object({
  priceChange: orderPriceChangeSchema.optional(),
});

export function buildOrderPriceChangeState(
  orderId: number,
  notice: OrderPriceChangeNotice,
): { priceChange: OrderPriceChangeNotice & { orderId: number } } {
  return {
    priceChange: {
      orderId,
      previousPrice: notice.previousPrice,
      currentPrice: notice.currentPrice,
      currency: notice.currency,
    },
  };
}

export function readOrderPriceChangeNotice(
  locationState: unknown,
  order: OrderPriceChangeTarget,
): OrderPriceChangeNotice | null {
  const parsed = orderLocationStateSchema.safeParse(locationState);
  const notice = parsed.success ? parsed.data.priceChange : undefined;

  if (
    notice === undefined ||
    notice.orderId !== order.orderId ||
    order.status !== ORDER_STATUS.PENDING ||
    order.payment?.status === PAYMENT_STATUS.PAID ||
    notice.currency !== order.currency ||
    isSameMoneyAmount(order.price, notice.previousPrice)
  ) {
    return null;
  }

  return {
    previousPrice: notice.previousPrice,
    currentPrice: order.price,
    currency: order.currency,
  };
}
