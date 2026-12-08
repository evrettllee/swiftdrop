import {
  SAVED_ADDRESS_FIELD_LENGTH,
  SAVED_ADDRESS_VALIDATION_MESSAGES,
  SAVED_ADDRESSES_MAX_COUNT,
} from '@/entities/saved-address';
import { UI_TEXTS } from '@/shared/config';

import { ADDRESS_SORT, type AddressSort } from '../model/address-sort';

export const SAVED_ADDRESS_LABEL_PRESETS = ['Дом', 'Работа', 'Учёба'] as const;

export const ADDRESS_SORT_LABELS: Record<AddressSort, string> = {
  [ADDRESS_SORT.RECENT]: 'Недавно изменённые',
  [ADDRESS_SORT.NAME_ASC]: 'По названию: А–Я',
  [ADDRESS_SORT.NAME_DESC]: 'По названию: Я–А',
  [ADDRESS_SORT.OLDEST]: 'Давно изменённые',
};

export const ADDRESSES_TEXTS = {
  PAGE_TITLE: UI_TEXTS.ADDRESSES,
  countSummary: (count: number): string => `Сохранено ${count} из ${SAVED_ADDRESSES_MAX_COUNT}`,
  ADD_ADDRESS: 'Добавить адрес',
  EDIT_ACTION: 'Редактировать',
  DELETE_ACTION: 'Удалить',
  MAKE_DEFAULT_ACTION: 'Сделать основным',
  REMOVE_DEFAULT_ACTION: 'Убрать по умолчанию',
  DEFAULT_BADGE: 'По умолчанию',
  SORT_LABEL: 'Сортировка адресов',
  menuLabel: (addressName: string): string => `Действия для адреса ${addressName}`,
  updatedAt: (date: string): string => `Обновлён ${date}`,
  RETRY: 'Повторить',
  SAVE: 'Сохранить',
  SAVING: 'Сохраняем...',
  CANCEL: 'Отмена',
  LIMIT_TITLE: 'Достигнут лимит сохранённых адресов',
  LIMIT_TEXT: `Можно сохранить не более ${SAVED_ADDRESSES_MAX_COUNT} адресов. Удалите лишний адрес, чтобы добавить новый.`,
  EMPTY_TITLE: 'Сохранённых адресов пока нет',
  EMPTY_TEXT: 'Сохраните дом, работу или частые точки, чтобы выбирать их при оформлении заказа.',
  CREATE_DIALOG_TITLE: 'Новый адрес',
  EDIT_DIALOG_TITLE: 'Изменить адрес',
  DELETE_DIALOG_TITLE: 'Удалить адрес?',
  deleteDialogText: (addressLine: string): string =>
    `Адрес «${addressLine}» будет удалён из списка. Данные уже оформленных заказов останутся без изменений.`,
  DELETE_CONFIRM: 'Удалить',
  DELETING: 'Удаляем...',
  FIELD_LABEL: 'Метка (необязательно)',
  OTHER_LABEL: 'Другое',
  FIELD_CUSTOM_LABEL: 'Своя метка',
  FIELD_CUSTOM_LABEL_PLACEHOLDER: 'Например, Дача или Склад',
  FIELD_ADDRESS: 'Адрес',
  FIELD_ADDRESS_HINT: 'Выберите адрес из подсказок, чтобы сохранить точные координаты.',
  FIELD_APARTMENT: 'Квартира или офис (необязательно)',
  FIELD_APARTMENT_PLACEHOLDER: 'Необязательно',
  FIELD_IS_DEFAULT: 'Сделать адресом по умолчанию',
  VALIDATION_ADDRESS_REQUIRED: 'Выберите адрес из подсказок',
  VALIDATION_ADDRESS_INCOMPLETE: 'Выберите адрес с городом, улицей и номером дома',
  VALIDATION_LABEL_TOO_LONG: SAVED_ADDRESS_VALIDATION_MESSAGES.LABEL_TOO_LONG,
  VALIDATION_APARTMENT_TOO_LONG: SAVED_ADDRESS_VALIDATION_MESSAGES.APARTMENT_TOO_LONG,
  CITY_MAX_LENGTH: SAVED_ADDRESS_FIELD_LENGTH.CITY,
  STREET_MAX_LENGTH: SAVED_ADDRESS_FIELD_LENGTH.STREET,
  HOUSE_MAX_LENGTH: SAVED_ADDRESS_FIELD_LENGTH.HOUSE,
  TOAST_CREATED_TITLE: 'Адрес сохранён',
  TOAST_CREATED_TEXT: 'Новый адрес добавлен в список.',
  TOAST_UPDATED_TITLE: 'Адрес обновлён',
  TOAST_UPDATED_TEXT: 'Изменения сохранены.',
  TOAST_DELETED_TITLE: 'Адрес удалён',
  TOAST_DELETED_TEXT: 'Адрес удалён из сохранённых.',
  TOAST_DEFAULT_SET_TITLE: 'Основной адрес обновлён',
  TOAST_DEFAULT_SET_TEXT: 'Адрес отмечен как основной для оформления заказа.',
  TOAST_DEFAULT_REMOVED_TITLE: 'Статус снят',
  TOAST_DEFAULT_REMOVED_TEXT: 'Адрес больше не выбран по умолчанию.',
} as const;

export const ADDRESSES_TOAST_KEYS = {
  SAVED_ADDRESS: 'saved-address',
} as const;
