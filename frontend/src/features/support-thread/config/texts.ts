import { SUPPORT_SEND_FAILURE, type SupportSendFailure } from '@/shared/support-api';

export const SUPPORT_THREAD_TEXTS = {
  EMPTY: 'Сообщений пока нет',
  RETRY: 'Повторить',
  INCOMING_PHOTO: 'Новое фото',
  incoming: (text: string) => `Новое сообщение: ${text}`,
} as const;

export const SUPPORT_ATTACHMENT_TEXTS = {
  ATTACH_PHOTO: 'Прикрепить фото',
  ADD_PHOTO: 'Добавить фото',
  ATTACH_HINT: 'До 3 фото · JPEG, PNG, WebP · до 5 МБ',
  PREVIEW_ALT: 'Выбранное фото к сообщению',
  PHOTO_ALT: 'Фотография в обращении',
  OPEN_PHOTO: 'Открыть фото',
  CLOSE_VIEW: 'Закрыть',
  PHOTO_LOAD_ERROR: 'Не удалось загрузить фото',
  RETRY_PHOTO: 'Повторить',
  ERROR_EMPTY_FILE: 'Файл изображения не должен быть пустым',
  ERROR_TOO_LARGE: 'Размер изображения не должен превышать 5 МБ',
  ERROR_TOO_MANY_FILES: 'Можно прикрепить не более 3 фотографий',
  ERROR_COMBINED_TOO_LARGE: 'Суммарный размер фотографий не должен превышать 15 МБ',
  ERROR_UNSUPPORTED_FORMAT: 'Поддерживаются только изображения JPEG, PNG и WebP',
  ERROR_HEIC: 'Формат HEIC пока не поддерживается. Выберите JPEG, PNG или WebP',
  ERROR_ANIMATED: 'Анимированные изображения не поддерживаются',
  openPreviewItem: (index: number, total: number) => `Предпросмотр фото ${index} из ${total}`,
  openPhotoItem: (index: number, total: number) => `Открыть фото ${index} из ${total}`,
  removePhotoItem: (index: number) => `Убрать фото ${index}`,
  countLabel: (count: number) => `${count} фото`,
  withTextPreview: (count: number, text: string) => `${count} фото · ${text}`,
} as const;

export const SEND_FAILURE_TEXTS: Record<
  Exclude<SupportSendFailure, typeof SUPPORT_SEND_FAILURE.CLOSED>,
  string
> = {
  [SUPPORT_SEND_FAILURE.TOO_MANY]: 'Слишком много сообщений, подождите минуту',
  [SUPPORT_SEND_FAILURE.VALIDATION]: 'Не удалось загрузить фото',
  [SUPPORT_SEND_FAILURE.UNAVAILABLE]: 'Сервис хранения файлов временно недоступен',
  [SUPPORT_SEND_FAILURE.NETWORK]: 'Не отправлено.',
  [SUPPORT_SEND_FAILURE.OTHER]: 'Не удалось отправить сообщение. Попробуйте ещё раз',
};
