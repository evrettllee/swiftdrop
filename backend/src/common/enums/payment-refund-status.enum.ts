export const PAYMENT_REFUND_STATUS_VALUES = [
  'pending',
  'requires_action',
  'succeeded',
  'failed',
  'canceled',
] as const;

export type PaymentRefundStatus = (typeof PAYMENT_REFUND_STATUS_VALUES)[number];

export const PAYMENT_REFUND_STATUS = {
  PENDING: 'pending',
  REQUIRES_ACTION: 'requires_action',
  SUCCEEDED: 'succeeded',
  FAILED: 'failed',
  CANCELED: 'canceled',
} as const satisfies Record<string, PaymentRefundStatus>;
