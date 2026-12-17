import type { OrderTransaction } from '@/common/database/order-status-transition';
import type { PaymentRefundStatus } from '@/common/enums/payment-refund-status.enum';
import type {
  CHECKOUT_SESSION_STATUS,
  ORDER_REFUND,
  PAYMENT_EVENT,
  PAYMENT_RETURN_RESULT,
  PENDING_PAYMENT_OUTCOME,
  SESSION_EXPIRE_RESULT,
} from '../constants/payments.constants';

export type CheckoutSessionInput = {
  orderId: number;
  amountMinor: number;
  currency: string;
  description: string;
  successUrl: string;
  cancelUrl: string;
  expiresAt: Date;
};

export type CheckoutSession = {
  sessionId: string;
  url: string;
};

export type SessionExpireResult =
  (typeof SESSION_EXPIRE_RESULT)[keyof typeof SESSION_EXPIRE_RESULT];

export type CheckoutSessionStatus =
  (typeof CHECKOUT_SESSION_STATUS)[keyof typeof CHECKOUT_SESSION_STATUS];

export type CheckoutSessionState = {
  status: CheckoutSessionStatus;
  isPaid: boolean;
  paymentRef: string | null;
  orderId: number | null;
  amountMinor: number | null;
  currency: string | null;
};

export type GatewayRefund = {
  refundId: string;
  paymentRef: string | null;
  amountMinor: number | null;
  currency: string | null;
  status: PaymentRefundStatus | null;
  createdAt: Date | null;
  failureReason: string | null;
  pendingReason: string | null;
  nextActionType: string | null;
};

export type OrderRefund = (typeof ORDER_REFUND)[keyof typeof ORDER_REFUND];

export type RefundProcessingOutcome =
  'refunded' | 'pending' | 'requires_action' | 'failed' | 'skipped';

export type ProcessRefundOptions = {
  orderTx?: OrderTransaction;
  checkExistingRefunds?: boolean;
  allowCreateRefund?: boolean;
  throwOnTransientFailure?: boolean;
  allowCancelActiveOrder?: boolean;
  expectedClaimAt?: Date;
  now?: Date;
};

export type PendingPaymentOutcome =
  (typeof PENDING_PAYMENT_OUTCOME)[keyof typeof PENDING_PAYMENT_OUTCOME];

export type ReconciliationSummary = {
  orderCount: number;
  failedOrderCount: number;
  processedCount: number;
  confirmedCount: number;
  pendingCount: number;
  skippedCount: number;
  failedCount: number;
  outcomes: Record<PendingPaymentOutcome, number>;
};

type PaymentEventBase = {
  orderId: number;
  sessionId: string;
};

export type PaidEvent = PaymentEventBase & {
  type: typeof PAYMENT_EVENT.PAID;
  paymentRef: string;
  amountMinor: number;
  currency: string;
  paidAt?: Date;
};

export type ExpiredEvent = PaymentEventBase & {
  type: typeof PAYMENT_EVENT.EXPIRED;
};

export type RefundEvent = {
  type: typeof PAYMENT_EVENT.REFUND;
  eventType: string;
  eventCreatedAt: Date;
  refund: GatewayRefund;
};

export type PaymentEvent = PaidEvent | ExpiredEvent | RefundEvent;

export type PaymentReturnResult =
  (typeof PAYMENT_RETURN_RESULT)[keyof typeof PAYMENT_RETURN_RESULT];

export type StartedPayment = {
  paymentId: number;
  checkoutUrl: string;
};
