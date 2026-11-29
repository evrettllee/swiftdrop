export const ADDRESS_ID_ROUTE_PARAM = 'addressId';

export const ADDRESSES_ROUTES = {
  BASE: 'addresses',
  BY_ID: `:${ADDRESS_ID_ROUTE_PARAM}`,
} as const;

export const SAVED_ADDRESSES_MAX_COUNT = 20;

export const ADDRESSES_MESSAGES = {
  ADDRESS_ID_INVALID: 'Некорректный идентификатор адреса',
  NOT_FOUND: 'Сохранённый адрес не найден',
  LIMIT_REACHED: `Можно сохранить не более ${SAVED_ADDRESSES_MAX_COUNT} адресов`,
  DEFAULT_CONFLICT: 'Не удалось назначить адрес по умолчанию, попробуйте ещё раз',
  BUSY: 'Список адресов сейчас обновляется, попробуйте ещё раз',
  NOTHING_TO_UPDATE: 'Укажите хотя бы одно поле для обновления',
  IS_DEFAULT_INVALID: 'Поле адреса по умолчанию должно быть логическим значением',
} as const;

export const ADDRESSES_LOG_MESSAGES = {
  USER_BUSY: 'Saved address lock contention',
  CREATED: 'Saved address created',
  UPDATED: 'Saved address updated',
  DELETED: 'Saved address deleted',
} as const;
