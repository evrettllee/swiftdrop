import { APARTMENT_MAX_LENGTH, ROUTE_POINT, type RoutePointKind, UI_TEXTS } from '@/shared/config';
import { NAME_MAX_LENGTH, NAME_MIN_LENGTH, PHONE_EXAMPLE } from '@/shared/lib/person-validation';

export const CHECKOUT_TEXTS = {
  PAGE_TITLE: UI_TEXTS.NEW_ORDER,
  SECTION_ROUTE: 'Маршрут',
  SECTION_RECIPIENT: 'Получатель',
  SECTION_PACKAGE: 'Посылка',
  SECTION_SUMMARY: 'Стоимость',
  ADDRESS: 'Адрес',
  APARTMENT: 'Квартира или офис',
  APARTMENT_PLACEHOLDER: 'Необязательно',
  RECIPIENT_NAME: 'Имя и фамилия',
  RECIPIENT_PHONE: 'Телефон',
  RECIPIENT_PRIVACY_NOTICE:
    'Указывая данные другого человека, вы подтверждаете, что вправе передать их для организации доставки.',
  SUBMIT: 'Перейти к оплате',
  demandTitle: (coefficient: string) => `Повышенный спрос ×${coefficient}`,
  DEMAND_TEXT:
    'Сейчас много заказов, поэтому цена выше обычной. Коэффициент закрепится за заказом на момент оплаты.',
  ADDRESS_REQUIRED: 'Выберите адрес из подсказок или отметьте точку на карте',
  HOUSE_REQUIRED: 'Выберите адрес с номером дома',
  PACKAGE_INVALID: 'Проверьте вес и размеры посылки',
  WAIT_FOR_ESTIMATE: 'Стоимость ещё рассчитывается. Подождите секунду и повторите',
} as const;

export const CHECKOUT_SAVED_ADDRESS_TEXTS = {
  TRIGGER: 'Сохранённые адреса',
  POPOVER_LABEL: 'Выбор сохранённого адреса',
  DEFAULT_BADGE: 'По умолчанию',
  MANAGE_ADDRESSES: 'Управление адресами',
  MANAGE_LINK_DESKTOP: 'Управление адресами →',
  EMPTY: 'Сохранённых адресов пока нет',
  RETRY: 'Повторить',
  sheetTitle: (kind: RoutePointKind): string =>
    kind === ROUTE_POINT.PICKUP ? 'Выберите адрес «Откуда»' : 'Выберите адрес «Куда»',
} as const;

export const CHECKOUT_SAVE_ADDRESS_TEXTS = {
  LABEL: 'Сохранить в адресах',
  TOAST_KEY: 'checkout-save-address',
  LIMIT_TITLE: 'Адрес не сохранён в список',
  LIMIT_TEXT: 'Достигнут лимит в 20 сохранённых адресов. Заказ оформляется дальше.',
  ERROR_TITLE: 'Не удалось сохранить адрес',
  ERROR_CONTINUE_SUFFIX: 'Заказ оформляется дальше.',
} as const;

export const CHECKOUT_VALIDATION_MESSAGES = {
  RECIPIENT_NAME_REQUIRED: 'Введите имя и фамилию получателя',
  RECIPIENT_NAME_TOO_SHORT: `Имя получателя должно содержать минимум ${NAME_MIN_LENGTH} символа`,
  RECIPIENT_NAME_TOO_LONG: `Имя получателя должно содержать не больше ${NAME_MAX_LENGTH} символов`,
  RECIPIENT_NAME_INVALID: 'Имя получателя может содержать только буквы, пробел, дефис и апостроф',
  RECIPIENT_PHONE_REQUIRED: 'Введите телефон получателя',
  RECIPIENT_PHONE_INVALID: `Введите номер полностью, например ${PHONE_EXAMPLE}`,
  APARTMENT_TOO_LONG: `Квартира или офис: не больше ${APARTMENT_MAX_LENGTH} символов`,
} as const;
