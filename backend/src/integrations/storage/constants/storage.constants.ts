export const STORAGE_MIME_TYPE = {
  JPEG: 'image/jpeg',
  PNG: 'image/png',
  WEBP: 'image/webp',
} as const;

export const STORAGE_MIME_EXTENSION = {
  [STORAGE_MIME_TYPE.JPEG]: 'jpg',
  [STORAGE_MIME_TYPE.PNG]: 'png',
  [STORAGE_MIME_TYPE.WEBP]: 'webp',
} as const;

export const STORAGE_MAGIC_HEADER_BYTES = 12;
export const STORAGE_MULTIPART_PART_BYTES = 5 * 1024 * 1024;
export const STORAGE_MAX_KEY_LENGTH = 255;
export const STORAGE_SIGNED_URL_MIN_TTL_SECONDS = 1;
export const STORAGE_SIGNED_URL_MAX_TTL_SECONDS = 300;
export const STORAGE_KEY_PREFIX_PATTERN = /^[a-z0-9](?:[a-z0-9/-]{0,62}[a-z0-9])?$/;
export const STORAGE_KEY_PATTERN = /^[a-z0-9][a-z0-9/._-]{1,254}$/;
export const STORAGE_DISALLOWED_KEY_SUBSTRINGS = ['..', './', '//', '\\'] as const;

export const STORAGE_DEFAULT_CONTENT_DISPOSITION = 'attachment';
export const STORAGE_CACHE_CONTROL_PRIVATE = 'private, max-age=0, must-revalidate';
export const STORAGE_OCTET_STREAM_CONTENT_TYPE = 'application/octet-stream';

export const STORAGE_NOT_FOUND_STATUS_CODE = 404;
export const STORAGE_NOT_FOUND_ERROR_NAMES = ['NotFound', 'NoSuchKey', 'NoSuchBucket'] as const;
export const STORAGE_BUCKET_EXISTS_ERROR_NAMES = [
  'BucketAlreadyOwnedByYou',
  'BucketAlreadyExists',
] as const;
export const STORAGE_NO_POLICY_ERROR_NAMES = ['NoSuchBucketPolicy'] as const;
export const STORAGE_UNSUPPORTED_ERROR_NAMES = ['NotImplemented', 'MethodNotAllowed'] as const;

export const STORAGE_PUBLIC_GRANTEE_URI_SUFFIXES = ['/AllUsers', '/AuthenticatedUsers'] as const;

export const STORAGE_ERROR_CODE = {
  UNCONFIGURED: 'storage_unconfigured',
  UNAVAILABLE: 'storage_unavailable',
  OBJECT_NOT_FOUND: 'storage_object_not_found',
  INVALID_KEY: 'storage_invalid_key',
  INVALID_POLICY: 'storage_invalid_policy',
  EMPTY_FILE: 'storage_empty_file',
  FILE_TOO_LARGE: 'storage_file_too_large',
  UNSUPPORTED_FILE_TYPE: 'storage_unsupported_file_type',
  SIGNED_URL_TTL_INVALID: 'storage_signed_url_ttl_invalid',
  BUCKET_INIT_FAILED: 'storage_bucket_init_failed',
  BUCKET_NOT_PRIVATE: 'storage_bucket_not_private',
  UPLOAD_FAILED: 'storage_upload_failed',
  DELETE_FAILED: 'storage_delete_failed',
} as const;

export const STORAGE_MESSAGES = {
  UNCONFIGURED: 'Хранилище файлов не настроено',
  UNAVAILABLE: 'Хранилище файлов временно недоступно',
  OBJECT_NOT_FOUND: 'Объект хранилища не найден',
  INVALID_KEY: 'Некорректный ключ объекта хранилища',
  INVALID_POLICY: 'Некорректная политика загрузки файла',
  EMPTY_FILE: 'Файл не должен быть пустым',
  FILE_TOO_LARGE: 'Превышен допустимый размер файла',
  UNSUPPORTED_FILE_TYPE: 'Неподдерживаемый формат файла',
  SIGNED_URL_TTL_INVALID: 'Некорректное время жизни временной ссылки',
  BUCKET_INIT_FAILED: 'Не удалось инициализировать приватный бакет хранилища',
  BUCKET_NOT_PRIVATE: 'Бакет хранилища имеет небезопасный публичный доступ',
  UPLOAD_FAILED: 'Не удалось загрузить файл в хранилище',
  DELETE_FAILED: 'Не удалось удалить файл из хранилища',
} as const;

export const STORAGE_LOG_MESSAGES = {
  INIT_READY: 'Storage bucket verified',
  INIT_CREATED: 'Private storage bucket created',
  POLICY_CHECK_UNSUPPORTED: 'Storage bucket policy inspection unsupported by endpoint',
  ACL_CHECK_UNSUPPORTED: 'Storage bucket ACL inspection unsupported by endpoint',
  OPERATION_FAILED: 'Storage operation failed',
  ORPHAN_ABORT_FAILED: 'Failed to abort incomplete multipart upload',
  ORPHAN_CLEANUP_FAILED: 'Failed to delete uploaded object during cleanup',
} as const;
