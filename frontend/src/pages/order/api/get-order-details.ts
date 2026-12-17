import {
  http,
  type HttpOptions,
  type OrderDetails,
  orderDetailsSchema,
  ORDERS_API_PATHS,
} from '@/shared/api';
import { syncServerClock } from '@/shared/lib/clock';

export async function getOrderDetails(
  orderId: number,
  options: HttpOptions = {},
): Promise<OrderDetails> {
  const startedAt = Date.now();
  const details = orderDetailsSchema.parse(
    await http.get(`${ORDERS_API_PATHS.ORDERS}/${orderId}`, options),
  );
  syncServerClock(details.serverNow, Math.round((startedAt + Date.now()) / 2));

  return details;
}
