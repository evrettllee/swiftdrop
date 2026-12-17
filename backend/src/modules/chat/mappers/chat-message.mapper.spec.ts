import { ORDER_STATUS, type OrderStatus } from '@/common/enums/order-status.enum';
import { ROLE } from '@/common/enums/role.enum';
import type { ChatMessageRow } from '../types/chat.types';
import { canSendInOrder, toChatHistoryPage, toChatMessage } from './chat-message.mapper';

const ORDER_ID = 77;
const CLIENT_USER_ID = 10;
const COURIER_USER_ID = 20;
const SENT_AT = '2026-10-22T12:00:00.000Z';

function row(
  messageId: number,
  senderId = CLIENT_USER_ID,
  attachmentUrl: string | null = null,
): ChatMessageRow {
  return {
    messageId,
    senderId,
    content: attachmentUrl && messageId === 99 ? null : `text ${messageId}`,
    attachmentUrl,
    sentAt: new Date(SENT_AT),
    isRead: false,
  };
}

function attachmentRow(
  attachmentId: number,
  position: number,
  mimeType: string,
  sizeBytes: number,
  width: number,
  height: number,
) {
  return { attachmentId, messageId: 99, position, mimeType, sizeBytes, width, height };
}

function rowsDown(from: number, to: number): ChatMessageRow[] {
  return Array.from({ length: from - to + 1 }, (_, index) => row(from - index));
}

describe('toChatMessage', () => {
  it.each([
    [CLIENT_USER_ID, ROLE.CLIENT],
    [COURIER_USER_ID, ROLE.COURIER],
  ])(
    'should tell the side of sender %i: %s, with null attachmentUrl for text',
    (senderId, senderRole) => {
      expect(toChatMessage(row(1, senderId), CLIENT_USER_ID, ORDER_ID)).toEqual({
        messageId: 1,
        senderRole,
        content: 'text 1',
        attachmentUrl: null,
        attachments: [],
        sentAt: SENT_AT,
        isRead: false,
      });
    },
  );

  it('should map legacy storage key to authorized retrieval route without exposing raw key', () => {
    const mapped = toChatMessage(
      row(99, COURIER_USER_ID, 'chat/orders/2026/11/secret-uuid.jpg'),
      CLIENT_USER_ID,
      ORDER_ID,
    );

    expect(mapped).toEqual({
      messageId: 99,
      senderRole: ROLE.COURIER,
      content: '',
      attachmentUrl: `/api/orders/${ORDER_ID}/messages/99/attachment`,
      attachments: [],
      sentAt: SENT_AT,
      isRead: false,
    });
    expect(mapped.attachmentUrl).not.toContain('secret-uuid');
  });

  it('should order child attachments by position then attachmentId and derive item URLs', () => {
    const mapped = toChatMessage(
      {
        ...row(99, CLIENT_USER_ID, null),
        attachments: [
          attachmentRow(12, 1, 'image/png', 2048, 300, 200),
          attachmentRow(5, 0, 'image/jpeg', 1024, 100, 100),
        ],
      },
      CLIENT_USER_ID,
      ORDER_ID,
    );

    expect(mapped.attachmentUrl).toBe(`/api/orders/${ORDER_ID}/messages/99/attachments/5`);
    expect(mapped.attachments).toEqual([
      {
        attachmentId: 5,
        url: `/api/orders/${ORDER_ID}/messages/99/attachments/5`,
        mimeType: 'image/jpeg',
        sizeBytes: 1024,
        width: 100,
        height: 100,
      },
      {
        attachmentId: 12,
        url: `/api/orders/${ORDER_ID}/messages/99/attachments/12`,
        mimeType: 'image/png',
        sizeBytes: 2048,
        width: 300,
        height: 200,
      },
    ]);
  });
});

describe('toChatHistoryPage', () => {
  it('should drop the extra row, put the oldest first and point at it', () => {
    const page = toChatHistoryPage(rowsDown(10, 7), 3, CLIENT_USER_ID, ORDER_ID);

    expect(page.items.map((item) => item.messageId)).toEqual([8, 9, 10]);
    expect(page.nextBeforeId).toBe(8);
  });

  it.each([
    ['the page is full', 3],
    ['the page is short', 2],
  ])('should end the history when %s and nothing is left', (_, size) => {
    const page = toChatHistoryPage(rowsDown(size, 1), 3, CLIENT_USER_ID, ORDER_ID);

    expect(page.items).toHaveLength(size);
    expect(page.nextBeforeId).toBeNull();
  });

  it('should give an empty page for an empty chat', () => {
    expect(toChatHistoryPage([], 3, CLIENT_USER_ID, ORDER_ID)).toEqual({
      items: [],
      nextBeforeId: null,
    });
  });
});

describe('canSendInOrder', () => {
  it.each<[OrderStatus, boolean]>([
    [ORDER_STATUS.PENDING, false],
    [ORDER_STATUS.AWAITING_CONFIRMATION, false],
    [ORDER_STATUS.CONFIRMED, false],
    [ORDER_STATUS.AWAITING_MANUAL_ASSIGNMENT, false],
    [ORDER_STATUS.COURIER_ASSIGNED, true],
    [ORDER_STATUS.PICKED_UP, true],
    [ORDER_STATUS.IN_TRANSIT, true],
    [ORDER_STATUS.DELIVERED, false],
    [ORDER_STATUS.CANCELLED, false],
    [ORDER_STATUS.REJECTED, false],
  ])('should give %s with a courier: %s', (status, expected) => {
    expect(canSendInOrder(status, true)).toBe(expected);
  });

  it('should not let anyone write without a courier', () => {
    expect(canSendInOrder(ORDER_STATUS.COURIER_ASSIGNED, false)).toBe(false);
  });

  it('should cover every status', () => {
    expect(Object.values(ORDER_STATUS)).toHaveLength(10);
  });
});
