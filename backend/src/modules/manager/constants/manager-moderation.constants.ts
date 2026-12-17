export const MANAGER_MODERATION_ROUTES = {
  CONFIRM: ':orderId/confirm',
  REJECT: ':orderId/reject',
} as const;

export const ORDER_NOT_CONFIRMABLE_CODE = 'ORDER_NOT_CONFIRMABLE';
export const ORDER_NOT_REJECTABLE_CODE = 'ORDER_NOT_REJECTABLE';
export const MODERATION_DEADLINE_EXPIRED_CODE = 'MODERATION_DEADLINE_EXPIRED';

export const MANAGER_MODERATION_MESSAGES = {
  ORDER_NOT_CONFIRMABLE: 'Подтвердить заказ в этом статусе нельзя',
  ORDER_NOT_REJECTABLE: 'Отклонить заказ в этом статусе нельзя',
  MODERATION_DEADLINE_EXPIRED: 'Время на подтверждение заказа истекло',
  PAYMENT_REQUIRED: 'Заказ ещё не подтверждён оплатой',
  BUSY: 'Заказ сейчас обновляется. Попробуйте ещё раз',
} as const;
