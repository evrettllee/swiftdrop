import { expect, test } from '@playwright/test';
import { type ChatMessage, CHAT_SENDER_ROLE } from '@/shared/api';
import { EMPTY_CHAT, withLatestPage, withMessage } from './chat-store';

function photoMessage(
  messageId: number,
  content: string,
  senderRole: ChatMessage['senderRole'] = CHAT_SENDER_ROLE.CLIENT,
): ChatMessage {
  return {
    messageId,
    senderRole,
    content,
    attachmentUrl: `/api/orders/101/messages/${messageId}/attachments/${messageId * 10}`,
    attachments: [
      {
        attachmentId: messageId * 10,
        url: `/api/orders/101/messages/${messageId}/attachments/${messageId * 10}`,
        mimeType: 'image/jpeg',
        sizeBytes: 1024,
        width: 100,
        height: 100,
      },
    ],
    sentAt: new Date(`2026-12-05T10:0${messageId}:00.000Z`),
    isRead: false,
  };
}

test('should store photo-only and captioned photo messages and deduplicate HTTP vs WebSocket delivery', () => {
  const photoOnly = photoMessage(11, '');
  const captioned = photoMessage(12, 'Наклейка на коробке', CHAT_SENDER_ROLE.COURIER);

  const afterHttp = withMessage(EMPTY_CHAT, photoOnly, CHAT_SENDER_ROLE.CLIENT);
  const afterDuplicateWs = withMessage(afterHttp, photoOnly, CHAT_SENDER_ROLE.CLIENT);
  expect(afterDuplicateWs.messages).toHaveLength(1);
  expect(afterDuplicateWs.messages[0].content).toBe('');
  expect(afterDuplicateWs.messages[0].attachmentUrl).toBe(
    '/api/orders/101/messages/11/attachments/110',
  );
  expect(afterDuplicateWs.messages[0].attachments).toHaveLength(1);

  const afterWsFirst = withMessage(afterDuplicateWs, captioned, CHAT_SENDER_ROLE.CLIENT);
  const afterHttpSecond = withMessage(afterWsFirst, captioned, CHAT_SENDER_ROLE.CLIENT);
  expect(afterHttpSecond.messages).toHaveLength(2);
  expect(afterHttpSecond.unreadCount).toBe(1);
});

test('should preserve attachment URLs when merging latest history page after reconnect', () => {
  const existing = photoMessage(21, 'У подъезда');
  const newer = photoMessage(22, '', CHAT_SENDER_ROLE.COURIER);

  const initial = withMessage(EMPTY_CHAT, existing, CHAT_SENDER_ROLE.CLIENT);
  const synced = withLatestPage(initial, {
    items: [existing, newer],
    nextBeforeId: null,
    unreadCount: 1,
    canSend: true,
  });

  expect(synced.messages.map((item) => item.messageId)).toEqual([21, 22]);
  expect(synced.messages[1].attachmentUrl).toBe('/api/orders/101/messages/22/attachments/220');
});
