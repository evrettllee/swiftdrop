export const AVATAR_MAX_SIZE_MB = 5;
export const BYTES_PER_MIB = 1024 * 1024;
export const AVATAR_MAX_BYTES = AVATAR_MAX_SIZE_MB * BYTES_PER_MIB;
export const AVATAR_MAX_DIMENSION = 8192;
export const AVATAR_MAX_PIXELS = 25_000_000;
export const AVATAR_OUTPUT_SIZE = 512;
export const AVATAR_OUTPUT_QUALITY = 0.85;

export const AVATAR_ALLOWED_MIME_TYPES: readonly string[] = [
  'image/jpeg',
  'image/png',
  'image/webp',
];

export const AVATAR_INPUT_ACCEPT = 'image/jpeg,image/png,image/webp';

export const AVATAR_TEXTS = {
  BUTTON_ADD: 'Добавить фото',
  BUTTON_EDIT: 'Изменить фото',
  CROP_TITLE: 'Редактирование фото',
  CROP_HINT: 'Переместите фото, чтобы выбрать нужную область',
  ZOOM_LABEL: 'Масштаб',
  ZOOM_IN: 'Увеличить',
  ZOOM_OUT: 'Уменьшить',
  RESET_CROP: 'Сбросить',
  VIEW_PHOTO: 'Посмотреть фото',
  VIEW_ALT: 'Фотография профиля в полном размере',
  VIEW_LOAD_ERROR: 'Не удалось загрузить фотографию',
  CLOSE_VIEW: 'Закрыть',
  PREVIEW_ALT: 'Предпросмотр фото профиля',
  CURRENT_ALT: 'Фото профиля',
  SELECT_FILE: 'Выбрать фото',
  REPLACE_FILE: 'Выбрать другое фото',
  SAVE: 'Сохранить фото',
  SAVING: 'Сохраняем...',
  DELETE: 'Удалить фото',
  DELETE_DIALOG_TITLE: 'Удалить фото профиля?',
  DELETE_DIALOG_TEXT: 'Вместо фотографии будут отображаться ваши инициалы.',
  DELETE_CONFIRM: 'Удалить',
  DELETING: 'Удаляем...',
  CANCEL: 'Отмена',
  ERROR_TYPE: 'Поддерживаются только изображения JPEG, PNG и WebP',
  ERROR_HEIC: 'Формат HEIC пока не поддерживается. Выберите JPEG, PNG или WebP',
  ERROR_ANIMATED: 'Анимированные изображения не поддерживаются',
  ERROR_DIMENSIONS: 'Размер изображения превышает допустимые ограничения',
  ERROR_SIZE: `Максимальный размер файла ${AVATAR_MAX_SIZE_MB} МБ`,
  ERROR_DECODE: 'Не удалось обработать изображение',
  TOAST_UPLOADED_TITLE: 'Фото обновлено',
  TOAST_UPLOADED_TEXT: 'Новый аватар сохранён в профиле.',
  TOAST_DELETED_TITLE: 'Фото удалено',
  TOAST_DELETED_TEXT: 'Теперь в профиле отображаются инициалы.',
} as const;
