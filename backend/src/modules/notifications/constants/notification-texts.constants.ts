import { NOTIFICATION_EVENT_TYPE } from '@/common/enums/notification-event-type.enum';

const REFERENCE_NUMBER_PREFIX = '№';

function formatReferenceNumber(id: number): string {
  return `${REFERENCE_NUMBER_PREFIX}${id}`;
}

export const NOTIFICATION_EVENT_TEMPLATES = {
  [NOTIFICATION_EVENT_TYPE.ORDER_AWAITING_CONFIRMATION]: {
    title: 'Новый оплаченный заказ',
    body: (orderId: number) =>
      `Заказ ${formatReferenceNumber(orderId)} оплачен и ожидает подтверждения`,
  },
  [NOTIFICATION_EVENT_TYPE.ORDER_CONFIRMED]: {
    title: 'Заказ подтверждён',
    body: (orderId: number) =>
      `Заказ ${formatReferenceNumber(orderId)} подтверждён и передан в поиск курьера`,
  },
  [NOTIFICATION_EVENT_TYPE.ORDER_REJECTED]: {
    title: 'Заказ отклонён',
    body: (orderId: number) => `Заказ ${formatReferenceNumber(orderId)} отклонён менеджером`,
  },
  [NOTIFICATION_EVENT_TYPE.ORDER_OFFER_RECEIVED]: {
    title: 'Новое предложение заказа',
    body: (orderId: number) =>
      `Доступно новое предложение по заказу ${formatReferenceNumber(orderId)}`,
  },
  [NOTIFICATION_EVENT_TYPE.ORDER_COURIER_ASSIGNED]: {
    title: 'Курьер назначен',
    body: (orderId: number) => `Для заказа ${formatReferenceNumber(orderId)} назначен курьер`,
  },
  [NOTIFICATION_EVENT_TYPE.ORDER_ASSIGNED]: {
    title: 'Назначен заказ',
    body: (orderId: number) => `Вам назначен заказ ${formatReferenceNumber(orderId)}`,
  },
  [NOTIFICATION_EVENT_TYPE.ORDER_UNASSIGNED]: {
    title: 'Заказ снят',
    body: (orderId: number) => `Заказ ${formatReferenceNumber(orderId)} переназначен или снят`,
  },
  [NOTIFICATION_EVENT_TYPE.ORDER_PICKED_UP]: {
    title: 'Посылка забрана',
    body: (orderId: number) => `Курьер забрал посылку по заказу ${formatReferenceNumber(orderId)}`,
  },
  [NOTIFICATION_EVENT_TYPE.ORDER_IN_TRANSIT]: {
    title: 'Заказ в пути',
    body: (orderId: number) => `Курьер везёт заказ ${formatReferenceNumber(orderId)}`,
  },
  [NOTIFICATION_EVENT_TYPE.ORDER_DELIVERED]: {
    title: 'Заказ доставлен',
    body: (orderId: number) => `Заказ ${formatReferenceNumber(orderId)} успешно доставлен`,
  },
  [NOTIFICATION_EVENT_TYPE.ORDER_CANCELLED]: {
    title: 'Заказ отменён',
    body: (orderId: number) => `Заказ ${formatReferenceNumber(orderId)} отменён`,
  },
  [NOTIFICATION_EVENT_TYPE.ORDER_MANUAL_ASSIGNMENT]: {
    title: 'Требуется ручное назначение',
    body: (orderId: number) =>
      `Заказ ${formatReferenceNumber(orderId)} ожидает ручного назначения курьера`,
  },
  [NOTIFICATION_EVENT_TYPE.PAYMENT_SUCCEEDED]: {
    title: 'Оплата прошла успешно',
    body: (orderId: number) =>
      `Оплата по заказу ${formatReferenceNumber(orderId)} прошла успешно. Ожидается подтверждение менеджером`,
  },
  [NOTIFICATION_EVENT_TYPE.PAYMENT_REFUNDED]: {
    title: 'Возврат средств оформлен',
    body: (orderId: number) =>
      `Выполнен возврат оплаты по заказу ${formatReferenceNumber(orderId)}`,
  },
  [NOTIFICATION_EVENT_TYPE.SUPPORT_TICKET_CREATED]: {
    title: 'Новое обращение в поддержку',
    body: (ticketId: number) => `Создано новое обращение ${formatReferenceNumber(ticketId)}`,
  },
  [NOTIFICATION_EVENT_TYPE.SUPPORT_TICKET_REPLY]: {
    title: 'Ответ в обращении',
    body: (ticketId: number) => `Новое сообщение в обращении ${formatReferenceNumber(ticketId)}`,
  },
  [NOTIFICATION_EVENT_TYPE.SUPPORT_TICKET_CLOSED]: {
    title: 'Обращение закрыто',
    body: (ticketId: number) => `Обращение в поддержку ${formatReferenceNumber(ticketId)} закрыто`,
  },
  [NOTIFICATION_EVENT_TYPE.REVIEW_RECEIVED]: {
    title: 'Новый отзыв о доставке',
    body: (orderId: number, rating: number) =>
      `Получена оценка ${rating} из 5 по заказу ${formatReferenceNumber(orderId)}`,
  },
  [NOTIFICATION_EVENT_TYPE.SECURITY_PASSWORD_CHANGED]: {
    title: 'Пароль изменён',
    body: 'Пароль вашего аккаунта изменён, остальные сеансы завершены',
  },
  [NOTIFICATION_EVENT_TYPE.SECURITY_INITIAL_PASSWORD_SET]: {
    title: 'Пароль установлен',
    body: 'Для вашего аккаунта установлен пароль входа',
  },
  [NOTIFICATION_EVENT_TYPE.SECURITY_PASSWORD_RECOVERED]: {
    title: 'Пароль восстановлен',
    body: 'Пароль обновлён по ссылке восстановления, прежние сеансы завершены',
  },
  [NOTIFICATION_EVENT_TYPE.SECURITY_PASSWORD_RESET_COMPLETED]: {
    title: 'Пароль обновлён',
    body: 'Пароль установлен по ссылке сброса, прежние сеансы завершены',
  },
  [NOTIFICATION_EVENT_TYPE.SECURITY_EMAIL_VERIFIED]: {
    title: 'Email подтверждён',
    body: 'Адрес электронной почты аккаунта успешно подтверждён',
  },
  [NOTIFICATION_EVENT_TYPE.SECURITY_EMAIL_CHANGED]: {
    title: 'Email изменён',
    body: 'Адрес электронной почты аккаунта изменён, остальные сеансы завершены',
  },
  [NOTIFICATION_EVENT_TYPE.SECURITY_SESSIONS_REVOKED]: {
    title: 'Сеансы завершены',
    body: 'Все остальные активные сеансы вашего аккаунта завершены',
  },
  [NOTIFICATION_EVENT_TYPE.SECURITY_ADMIN_PASSWORD_RESET]: {
    title: 'Сброс пароля администратором',
    body: 'Администратор сбросил пароль и завершил активные сеансы аккаунта',
  },
  [NOTIFICATION_EVENT_TYPE.SECURITY_ADMIN_SESSIONS_REVOKED]: {
    title: 'Сеансы завершены администратором',
    body: 'Администратор завершил все активные сеансы аккаунта',
  },
} as const;

export const ORDER_EXPIRED_NOTIFICATION_TEXTS = {
  CLIENT: {
    title: 'Заказ отменён',
    body: (orderId: number) =>
      `Заказ ${formatReferenceNumber(orderId)} отменён: не удалось найти свободного курьера за отведённое время.`,
  },
  MANAGER: {
    title: 'Заказ отменён автоматически',
    body: (orderId: number) =>
      `Заказ ${formatReferenceNumber(orderId)} отменён: время поиска курьера истекло`,
  },
  MODERATION_CLIENT: {
    title: 'Заказ отменён',
    body: (orderId: number) =>
      `Заказ ${formatReferenceNumber(orderId)} отменён: время подтверждения заказа истекло.`,
  },
  MODERATION_MANAGER: {
    title: 'Заказ отменён автоматически',
    body: (orderId: number) =>
      `Заказ ${formatReferenceNumber(orderId)} отменён: время подтверждения заказа истекло`,
  },
} as const;
