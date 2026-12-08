import { expect, test } from '@playwright/test';
import { ApiError, API_ERROR_MESSAGES, HTTP_STATUS, NETWORK_ERROR_STATUS } from '@/shared/api';
import { supportTicketsPath } from './support-tickets';
import {
  buildCreateTicketFormData,
  buildSendSupportMessageFormData,
  resolveSupportAttachmentErrorMessage,
  SUPPORT_ATTACHMENT_MAX_BYTES,
  SUPPORT_ATTACHMENT_MAX_FILES,
  SUPPORT_ATTACHMENT_MAX_TOTAL_BYTES,
  SUPPORT_MULTIPART_FIELD,
  SUPPORT_SEND_FAILURE,
  SUPPORT_SIDE,
  SUPPORT_TOPIC,
  supportMessageSchema,
  supportSendErrorDetails,
} from './index';

const SAMPLE_PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

test('should enforce support attachment limits separate from order chat', () => {
  expect(SUPPORT_ATTACHMENT_MAX_FILES).toBe(3);
  expect(SUPPORT_ATTACHMENT_MAX_BYTES).toBe(5 * 1024 * 1024);
  expect(SUPPORT_ATTACHMENT_MAX_TOTAL_BYTES).toBe(15 * 1024 * 1024);
  expect(supportTicketsPath(SUPPORT_SIDE.AUTHOR)).toBe('/support/tickets');
  expect(supportTicketsPath(SUPPORT_SIDE.STAFF)).toBe('/manager/support/tickets');
});

test('should build multipart form data for ticket creation with photos and message replies', () => {
  const fileA = new File([SAMPLE_PNG], 'first.png', { type: 'image/png' });
  const fileB = new File([SAMPLE_PNG], 'second.png', { type: 'image/png' });

  const createBody = buildCreateTicketFormData({
    topic: SUPPORT_TOPIC.ORDER_PROBLEM,
    subject: null,
    orderId: 42,
    message: '   ',
    files: [fileA, fileB],
  });

  expect(createBody.get(SUPPORT_MULTIPART_FIELD.TOPIC)).toBe(SUPPORT_TOPIC.ORDER_PROBLEM);
  expect(createBody.get(SUPPORT_MULTIPART_FIELD.ORDER_ID)).toBe('42');
  expect(createBody.get(SUPPORT_MULTIPART_FIELD.SUBJECT)).toBeNull();
  expect(createBody.get(SUPPORT_MULTIPART_FIELD.MESSAGE)).toBeNull();
  expect(createBody.getAll(SUPPORT_MULTIPART_FIELD.FILES)).toHaveLength(2);

  const replyBody = buildSendSupportMessageFormData('  Уточнение  ', [fileA]);
  expect(replyBody.get(SUPPORT_MULTIPART_FIELD.TEXT)).toBe('Уточнение');
  expect(replyBody.getAll(SUPPORT_MULTIPART_FIELD.FILES)).toHaveLength(1);
});

test('should parse support message schemas with attachments and fallback defaults', () => {
  const withPhoto = supportMessageSchema.parse({
    id: 10,
    text: '',
    createdAt: '2026-10-26T12:00:00.000Z',
    fromStaff: false,
    authorName: 'Анна Кравец',
    isRead: false,
    attachments: [
      {
        id: 101,
        url: '/api/support/tickets/1/attachments/101',
        mimeType: 'image/png',
        sizeBytes: 1200,
        width: 300,
        height: 200,
      },
    ],
  });
  expect(withPhoto.attachments).toHaveLength(1);
  expect(withPhoto.text).toBe('');

  const legacyTextOnly = supportMessageSchema.parse({
    id: 11,
    text: 'Текст без поля вложений',
    createdAt: '2026-10-26T12:01:00.000Z',
    fromStaff: true,
    authorName: 'Елена, поддержка',
    isRead: true,
  });
  expect(legacyTextOnly.attachments).toEqual([]);
});

test('should map 413, 415, 503 and network errors for support attachment actions', () => {
  const tooLarge = new ApiError(HTTP_STATUS.CONTENT_TOO_LARGE, API_ERROR_MESSAGES.GENERIC, []);
  const badType = new ApiError(
    HTTP_STATUS.UNSUPPORTED_MEDIA_TYPE,
    'Поддерживаются только изображения JPEG, PNG и WebP',
    [],
  );
  const unavailable = new ApiError(HTTP_STATUS.SERVICE_UNAVAILABLE, API_ERROR_MESSAGES.GENERIC, []);
  const network = new ApiError(NETWORK_ERROR_STATUS, API_ERROR_MESSAGES.NETWORK, []);

  expect(resolveSupportAttachmentErrorMessage(tooLarge)).toBe(
    'Размер изображения не должен превышать 5 МБ',
  );
  expect(supportSendErrorDetails(badType)).toEqual({
    kind: SUPPORT_SEND_FAILURE.VALIDATION,
    message: 'Поддерживаются только изображения JPEG, PNG и WebP',
  });
  expect(supportSendErrorDetails(unavailable)).toEqual({
    kind: SUPPORT_SEND_FAILURE.UNAVAILABLE,
    message: 'Сервис хранения файлов временно недоступен',
  });
  expect(supportSendErrorDetails(network)).toEqual({
    kind: SUPPORT_SEND_FAILURE.NETWORK,
    message: null,
  });
});
