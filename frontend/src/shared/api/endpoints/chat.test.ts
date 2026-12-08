import { expect, test } from '@playwright/test';
import { ApiError } from '../http';
import { API_ERROR_MESSAGES, HTTP_STATUS, NETWORK_ERROR_STATUS } from '../request-config';
import {
  CHAT_API_PATHS,
  CHAT_SEND_FAILURE,
  CHAT_SENDER_ROLE,
  chatMessageSchema,
  toChatSendFailure,
} from './chat';

test('should parse chat messages with nullable attachmentUrl and default missing field to null', () => {
  expect(CHAT_API_PATHS.attachments(42)).toBe('/orders/42/messages/attachments');

  const withPhoto = chatMessageSchema.parse({
    messageId: 7,
    senderRole: CHAT_SENDER_ROLE.CLIENT,
    content: '',
    attachmentUrl: '/api/orders/42/messages/7/attachment',
    sentAt: '2026-12-05T12:00:00.000Z',
    isRead: false,
  });

  expect(withPhoto.attachmentUrl).toBe('/api/orders/42/messages/7/attachment');
  expect(withPhoto.attachments).toEqual([]);
  expect(withPhoto.content).toBe('');

  const multiPhoto = chatMessageSchema.parse({
    messageId: 9,
    senderRole: CHAT_SENDER_ROLE.CLIENT,
    content: 'Два фото',
    attachmentUrl: '/api/orders/42/messages/9/attachments/1',
    attachments: [
      {
        attachmentId: 1,
        url: '/api/orders/42/messages/9/attachments/1',
        mimeType: 'image/jpeg',
        sizeBytes: 1024,
        width: 100,
        height: 100,
      },
      {
        attachmentId: 2,
        url: '/api/orders/42/messages/9/attachments/2',
        mimeType: 'image/png',
        sizeBytes: 2048,
        width: 200,
        height: 150,
      },
    ],
    sentAt: '2026-12-05T12:02:00.000Z',
    isRead: false,
  });

  expect(multiPhoto.attachments).toHaveLength(2);

  const legacyText = chatMessageSchema.parse({
    messageId: 8,
    senderRole: CHAT_SENDER_ROLE.COURIER,
    content: 'Уже у подъезда',
    sentAt: '2026-12-05T12:01:00.000Z',
    isRead: true,
  });

  expect(legacyText.attachmentUrl).toBeNull();
  expect(legacyText.attachments).toEqual([]);
});

test('should map backend attachment and chat errors without dropping explicit backend messages', () => {
  expect(toChatSendFailure(new ApiError(HTTP_STATUS.CONFLICT, 'Чат закрыт'))).toEqual({
    kind: CHAT_SEND_FAILURE.CONFLICT,
    message: 'Чат закрыт',
  });
  expect(toChatSendFailure(new ApiError(HTTP_STATUS.TOO_MANY_REQUESTS, 'Лимит'))).toEqual({
    kind: CHAT_SEND_FAILURE.TOO_MANY,
    message: 'Лимит',
  });
  expect(
    toChatSendFailure(new ApiError(HTTP_STATUS.CONTENT_TOO_LARGE, API_ERROR_MESSAGES.GENERIC)),
  ).toEqual({
    kind: CHAT_SEND_FAILURE.VALIDATION,
    message: 'Размер изображения не должен превышать 5 МБ',
  });
  expect(
    toChatSendFailure(
      new ApiError(HTTP_STATUS.UNSUPPORTED_MEDIA_TYPE, 'Поддерживаются только JPEG, PNG и WebP'),
    ),
  ).toEqual({
    kind: CHAT_SEND_FAILURE.VALIDATION,
    message: 'Поддерживаются только JPEG, PNG и WebP',
  });
  expect(
    toChatSendFailure(new ApiError(HTTP_STATUS.UNPROCESSABLE_CONTENT, 'Файл повреждён')),
  ).toEqual({
    kind: CHAT_SEND_FAILURE.VALIDATION,
    message: 'Файл повреждён',
  });
  expect(
    toChatSendFailure(new ApiError(HTTP_STATUS.SERVICE_UNAVAILABLE, API_ERROR_MESSAGES.GENERIC)),
  ).toEqual({
    kind: CHAT_SEND_FAILURE.UNAVAILABLE,
    message: 'Сервис хранения файлов временно недоступен',
  });
  expect(toChatSendFailure(new ApiError(NETWORK_ERROR_STATUS, API_ERROR_MESSAGES.NETWORK))).toEqual(
    {
      kind: CHAT_SEND_FAILURE.NETWORK,
      message: API_ERROR_MESSAGES.NETWORK,
    },
  );
  expect(toChatSendFailure(new ApiError(500, 'Внутренняя ошибка'))).toBeNull();
  expect(toChatSendFailure(new Error('unexpected'))).toBeNull();
});
