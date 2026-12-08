import { NOTIFICATION_EVENT_TYPE } from '@/common/enums/notification-event-type.enum';

export const NOTIFICATION_EVENT_TEMPLATES = {
  [NOTIFICATION_EVENT_TYPE.ORDER_CONFIRMED]: {
    title: 'Заказ подтверждён',
    body: (orderId: number) => `Заказ #${orderId} оплачен и передан в поиск курьера`,
  },
  [NOTIFICATION_EVENT_TYPE.ORDER_OFFER_RECEIVED]: {
    title: 'Новое предложение заказа',
    body: (orderId: number) => `Доступно новое предложение по заказу #${orderId}`,
  },
  [NOTIFICATION_EVENT_TYPE.ORDER_COURIER_ASSIGNED]: {
    title: 'Курьер назначен',
    body: (orderId: number) => `Для заказа #${orderId} назначен курьер`,
  },
  [NOTIFICATION_EVENT_TYPE.ORDER_ASSIGNED]: {
    title: 'Назначен заказ',
    body: (orderId: number) => `Вам назначен заказ #${orderId}`,
  },
  [NOTIFICATION_EVENT_TYPE.ORDER_UNASSIGNED]: {
    title: 'Заказ снят',
    body: (orderId: number) => `Заказ #${orderId} переназначен или снят`,
  },
  [NOTIFICATION_EVENT_TYPE.ORDER_PICKED_UP]: {
    title: 'Посылка забрана',
    body: (orderId: number) => `Курьер забрал посылку по заказу #${orderId}`,
  },
  [NOTIFICATION_EVENT_TYPE.ORDER_IN_TRANSIT]: {
    title: 'Заказ в пути',
    body: (orderId: number) => `Курьер везёт заказ #${orderId}`,
  },
  [NOTIFICATION_EVENT_TYPE.ORDER_DELIVERED]: {
    title: 'Заказ доставлен',
    body: (orderId: number) => `Заказ #${orderId} успешно доставлен`,
  },
  [NOTIFICATION_EVENT_TYPE.ORDER_CANCELLED]: {
    title: 'Заказ отменён',
    body: (orderId: number) => `Заказ #${orderId} отменён`,
  },
  [NOTIFICATION_EVENT_TYPE.ORDER_MANUAL_ASSIGNMENT]: {
    title: 'Требуется ручное назначение',
    body: (orderId: number) => `Заказ #${orderId} ожидает ручного назначения курьера`,
  },
  [NOTIFICATION_EVENT_TYPE.PAYMENT_SUCCEEDED]: {
    title: 'Оплата прошла успешно',
    body: (orderId: number) => `Платёж по заказу #${orderId} подтверждён`,
  },
  [NOTIFICATION_EVENT_TYPE.PAYMENT_REFUNDED]: {
    title: 'Возврат средств оформлен',
    body: (orderId: number) => `Выполнен возврат оплаты по заказу #${orderId}`,
  },
  [NOTIFICATION_EVENT_TYPE.ORDER_CHAT_MESSAGE]: {
    title: 'Новое сообщение',
    body: (orderId: number) => `Новое сообщение в чате по заказу #${orderId}`,
  },
  [NOTIFICATION_EVENT_TYPE.SUPPORT_TICKET_CREATED]: {
    title: 'Новое обращение в поддержку',
    body: (ticketId: number) => `Создано новое обращение #${ticketId}`,
  },
  [NOTIFICATION_EVENT_TYPE.SUPPORT_TICKET_REPLY]: {
    title: 'Ответ в обращении',
    body: (ticketId: number) => `Новое сообщение в обращении #${ticketId}`,
  },
  [NOTIFICATION_EVENT_TYPE.SUPPORT_TICKET_CLOSED]: {
    title: 'Обращение закрыто',
    body: (ticketId: number) => `Обращение в поддержку #${ticketId} закрыто`,
  },
  [NOTIFICATION_EVENT_TYPE.REVIEW_RECEIVED]: {
    title: 'Новый отзыв о доставке',
    body: (orderId: number, rating: number) =>
      `Получена оценка ${rating} из 5 по заказу #${orderId}`,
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
