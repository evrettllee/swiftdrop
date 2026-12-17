import type { ORDER_STATUS } from '@/common/enums/order-status.enum';
import type { OrderRefund } from '@/modules/payments/types/payments.types';

export type ConfirmedOrder = {
  orderId: number;
  status: typeof ORDER_STATUS.CONFIRMED;
};

export type RejectedOrder = {
  orderId: number;
  status: typeof ORDER_STATUS.REJECTED;
  refund: OrderRefund;
};
