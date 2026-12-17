export const PAYMENT_VIEW = {
  PAID: 'paid',
  UNPAID: 'unpaid',
  REVIEW_REQUIRED: 'review_required',
  REFUND_PENDING: 'refund_pending',
  REFUND_PROCESSING: 'refund_processing',
  REFUND_REQUIRES_ACTION: 'refund_requires_action',
  REFUND_FAILED: 'refund_failed',
  REFUNDED: 'refunded',
} as const;

export type PaymentView = (typeof PAYMENT_VIEW)[keyof typeof PAYMENT_VIEW];

export const PAYMENT_VIEW_LABELS: Record<PaymentView, string> = {
  [PAYMENT_VIEW.PAID]: 'Оплачено',
  [PAYMENT_VIEW.UNPAID]: 'Не оплачено',
  [PAYMENT_VIEW.REVIEW_REQUIRED]: 'Требуется проверка оплаты',
  [PAYMENT_VIEW.REFUND_PENDING]: 'Возврат ожидает подтверждения',
  [PAYMENT_VIEW.REFUND_PROCESSING]: 'Возврат обрабатывается',
  [PAYMENT_VIEW.REFUND_REQUIRES_ACTION]: 'Требуется действие по возврату',
  [PAYMENT_VIEW.REFUND_FAILED]: 'Ошибка возврата',
  [PAYMENT_VIEW.REFUNDED]: 'Возврат средств выполнен',
};
