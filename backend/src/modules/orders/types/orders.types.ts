import type { OrderReviewSummary } from '@/common/database/order-review';
import type { OrderSupportTicket } from '@/common/database/order-support-ticket';
import type { ListPage } from '@/common/types/page.types';
import type { OrderStatus } from '@/common/enums/order-status.enum';
import type { PaymentRefundStatus } from '@/common/enums/payment-refund-status.enum';
import type { PaymentStatus } from '@/common/enums/payment-status.enum';
import type { ORDER_CANCELLED_BY } from '../constants/orders.constants';

export type CreatedOrder = {
  orderId: number;
  status: OrderStatus;
  price: number;
  currency: string;
  estimatedDeliveryAt: Date;
};

export type OrderAddressView = {
  city: string;
  street: string;
  house: string;
  apartment: string | null;
};

export type OrderListItem = {
  orderId: number;
  status: OrderStatus;
  price: number;
  currency: string;
  createdAt: Date;
  estimatedDeliveryAt: Date | null;
  pickup: OrderAddressView;
  delivery: OrderAddressView;
  courier: { name: string } | null;
  hasReview: boolean;
};

export type OrderListRow = Omit<OrderListItem, 'price' | 'currency' | 'courier' | 'hasReview'> & {
  price: string;
  courierFirstName: string | null;
  courierLastName: string | null;
  reviewId: number | null;
};

export type OrdersPage = ListPage<OrderListItem>;

export type OrderPointView = OrderAddressView & {
  latitude: number;
  longitude: number;
};

export type OrderParcelView = {
  weightKg: number;
  lengthCm: number;
  widthCm: number;
  heightCm: number;
  isFragile: boolean;
};

export type OrderHistoryEntry = {
  status: OrderStatus;
  changedAt: Date;
};

export type OrderHistoryRow = OrderHistoryEntry & {
  changedBy: number | null;
  comment: string | null;
};

export type OrderCancelledBy = (typeof ORDER_CANCELLED_BY)[keyof typeof ORDER_CANCELLED_BY];

export type OrderHistoryView = {
  history: OrderHistoryEntry[];
  cancelledBy: OrderCancelledBy | null;
  cancelReason: string | null;
  rejectionReason: string | null;
};

export type OrderPaymentView = {
  status: PaymentStatus;
  amountUsd: number;
  refundStatus: PaymentRefundStatus | null;
  refundRequiresReview: boolean;
  refundedAt: Date | null;
};

export type OrderDetails = {
  orderId: number;
  status: OrderStatus;
  price: number;
  currency: string;
  priceCoefficient: number;
  distanceKm: number;
  // The time of the trip given at the placement, in minutes; it does not follow the arrival
  // estimate. Null for orders placed before it was kept.
  estimatedMinutes: number | null;
  estimatedDeliveryAt: Date | null;
  createdAt: Date;
  paidAt: Date | null;
  confirmedAt: Date | null;
  serverNow: Date;
  confirmationExpiresAt: Date | null;
  autoSearchEndsAt: Date | null;
  assignmentExpiresAt: Date | null;
  recipient: { name: string; phone: string };
  parcel: OrderParcelView;
  pickup: OrderPointView;
  delivery: OrderPointView;
  history: OrderHistoryEntry[];
  cancelledBy: OrderCancelledBy | null;
  cancelReason: string | null;
  rejectionReason: string | null;
  payment: OrderPaymentView | null;
  supportTicket: OrderSupportTicket | null;
  review: OrderReviewSummary | null;
};

export type CancelledOrder = {
  orderId: number;
  status: OrderStatus;
};
