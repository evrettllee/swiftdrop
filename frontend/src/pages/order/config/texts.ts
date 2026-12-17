import { UI_TEXTS } from '@/shared/config';

export const ORDER_DETAILS_TEXTS = {
  BACK_TO_ORDERS: 'Все заказы',
  LOAD_FAILED: 'Не удалось загрузить заказ. Попробуйте ещё раз',
  LOAD_FAILED_TITLE: 'Не удалось загрузить заказ',
  NOT_FOUND_TITLE: 'Заказ не найден',
  NOT_FOUND_TEXT: 'Возможно, ссылка устарела или заказ оформлен с другой учётной записи.',
  RETRY: UI_TEXTS.RETRY,
  SECTION_PROGRESS: 'Ход заказа',
  SECTION_ROUTE: 'Маршрут',
  SECTION_RECIPIENT: 'Получатель и посылка',
  RECIPIENT: 'Получатель',
  PHONE: 'Телефон',
  WEIGHT: 'Вес',
  SIZE: 'Размеры',
  FRAGILE: 'Хрупкое',
  YES: 'Да',
  NO: 'Нет',
} as const;

const CANCEL_ORDER = 'Отменить заказ';

export const CANCEL_TEXTS = {
  title: (orderNumber: string) => `${CANCEL_ORDER} ${orderNumber}?`,
  CONFIRM: CANCEL_ORDER,
  KEEP: 'Не отменять',
  PAID_BEFORE: 'Курьер ещё не забрал посылку, поэтому заказ можно отменить. Для оплаты ',
  PAID_AFTER: ' будет оформлен возврат тем же способом оплаты.',
  UNPAID: 'Заказ ещё не оплачен, поэтому деньги не спишутся.',
  FAILED: 'Не удалось отменить заказ. Попробуйте ещё раз',
} as const;

// The lines of the price itself are PRICE_TEXTS of the price entity.
export const PAYMENT_TEXTS = {
  SECTION: 'Оплата',
  RETRY_PAY: 'Попробовать снова',
  CANCEL: CANCEL_ORDER,
  CANCEL_HINT: 'Отменить можно, пока курьер не забрал посылку.',
  REPEAT: 'Повторить заказ',
  REPEAT_HINT:
    'Адреса, получатель и посылка подставятся в новый заказ, стоимость рассчитаем заново',
  START_FAILED: 'Не удалось начать оплату. Попробуйте ещё раз',
  PRICE_CHANGED_TITLE: 'Стоимость доставки изменилась',
  priceChangedBody: (previousAmount: string, currentAmount: string): string =>
    `Предварительная стоимость составляла ${previousAmount}. Итоговая стоимость составляет ${currentAmount}. Проверьте сумму перед оплатой.`,
  pay: (amount: string) => `Оплатить ${amount}`,
} as const;

export const STATUS_LINE_TEXTS = {
  WAITING_TITLE: 'Заказ ждёт оплаты',
  waiting: (time: string) => `Оплатите до ${time}, иначе заказ отменится автоматически.`,
  FAILED_TITLE: 'Платёж не прошёл',
  failed: (time: string) =>
    `Деньги не списаны. Попробуйте ещё раз до ${time}, иначе заказ отменится автоматически.`,
  CHECKING_TITLE: 'Проверяем оплату',
  CHECKING: 'Это займёт несколько секунд.',
  MODERATION_TITLE: 'Заказ оплачен и ожидает подтверждения менеджером.',
  MODERATION_COUNTDOWN: 'До подтверждения',
  MODERATION_EXPIRING:
    'Если менеджер не успеет подтвердить заказ, он будет отменён автоматически, а деньги вернутся.',
  MODERATION_TEXT: 'Как только менеджер подтвердит заказ, начнётся поиск курьера.',
  MODERATION_EXPIRED_TITLE: 'Время подтверждения истекло',
  MODERATION_EXPIRED_TEXT: 'Обновляем статус заказа.',
  MODERATION_WARNING_SR: 'До окончания подтверждения осталось менее трёх минут.',
  MODERATION_CRITICAL_SR: 'До окончания подтверждения осталась одна минута.',
  CONFIRMED_TITLE: 'Ищем курьера',
  MANUAL_TITLE: 'Менеджер подбирает курьера',
  SEARCH_COUNTDOWN: 'До автоматической отмены',
  SEARCH_EXPIRING: 'Если курьер не найдётся, заказ будет отменён, а деньги возвращены.',
  MANUAL_EXPIRING:
    'Автоматический поиск завершён, менеджер подбирает курьера вручную. Если курьер не найдётся, заказ отменится автоматически, а деньги вернутся.',
  SEARCH_EXPIRED_TITLE: 'Время поиска истекло',
  SEARCH_EXPIRED_TEXT: 'Обновляем статус заказа.',
  SEARCH_WARNING_SR: 'До автоматической отмены осталось менее трёх минут.',
  SEARCH_CRITICAL_SR: 'До автоматической отмены осталась одна минута.',
  SEARCHING: 'Как только курьер примет заказ, он появится на карте.',
  pickupIn: (minutes: number) => `Курьер приедет за посылкой через ${minutes} мин`,
  deliveryIn: (minutes: number) => `Курьер привезёт посылку через ${minutes} мин`,
  deliveryBy: (time: string) => `Доставка ориентировочно к ${time}`,
  HEADING_TO_PICKUP: 'Курьер едет за посылкой',
  CARRYING: 'Курьер везёт посылку',
  OFFLINE_TITLE: 'Нет связи с курьером',
  offline: (duration: string) =>
    `Обновлено ${duration} назад. Время уточнится, когда связь вернётся.`,
  deliveredAt: (time: string) => `Доставлен в ${time}`,
  DELIVERED: 'Доставлен',
  recipient: (name: string) => `Получатель: ${name}`,
  CANCELLED_TITLE: 'Заказ отменён',
  REFUNDED: 'Возврат средств выполнен.',
  REFUND_PENDING: 'Возврат средств ожидает подтверждения.',
  REFUND_PROCESSING: 'Возврат средств обрабатывается.',
  REFUND_REQUIRES_ACTION:
    'Для завершения возврата средств требуется дополнительное подтверждение. Обратитесь в поддержку.',
  REFUND_FAILED: 'Не удалось выполнить возврат средств. Обратитесь в поддержку.',
  UNPAID_EXPIRED: (minutes: number) => `Не оплачен за ${minutes} минут`,
  UNPAID_CANCELLED: 'Деньги не списаны.',
  REJECTED_TITLE: 'Заказ отклонён',
  REJECTED_REFUND: 'Возврат средств ожидает подтверждения.',
} as const;
