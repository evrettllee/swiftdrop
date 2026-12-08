import type { TicketDetailsRow, TicketMessageRow } from '../types/support.types';
import {
  previewText,
  ticketTitle,
  toTicketDetails,
  toTicketListItem,
  toTicketMessage,
} from './support.mapper';

const AUTHOR_ID = 7;
const AT = new Date('2026-10-30T10:00:00.000Z');
const ROW: TicketDetailsRow = {
  ticketId: 3,
  userId: AUTHOR_ID,
  topic: 'order_problem',
  subject: null,
  status: 'open',
  awaitingStaff: false,
  lastMessageAt: AT,
  createdAt: AT,
  closedAt: null,
  orderId: 12,
  orderStatus: 'in_transit',
  lastMessageText: 'Ответ',
  lastMessageSenderId: 99,
  lastMessageSentAt: AT,
  lastMessageAttachmentCount: 0,
  unreadCount: 2,
  delivery: { city: 'Минск', street: 'ул. Ленина', house: '5', apartment: '12' },
};
const STAFF_MESSAGE: TicketMessageRow = {
  messageId: 40,
  ticketId: 3,
  senderId: 99,
  content: 'Мы проверим',
  sentAt: AT,
  isRead: false,
  senderFirstName: 'Анна',
  senderLastName: 'Секретова',
  attachments: [],
};

describe('ticket titles and previews', () => {
  it('should title a ticket by its subject for other and by the topic label otherwise', () => {
    expect(ticketTitle('other', 'Свой вопрос')).toBe('Свой вопрос');
    expect(ticketTitle('client_unreachable', null)).toBe('Клиент не выходит на связь');
  });

  it('should cut the last message to 120 characters and keep multi-code-point emoji whole', () => {
    expect(previewText('я'.repeat(200))).toHaveLength(120);
    expect(previewText('Коротко')).toBe('Коротко');
    const family = '\u{1F468}‍\u{1F469}‍\u{1F467}';
    expect(previewText(`${'я'.repeat(119)}${family}хвост`)).toBe(`${'я'.repeat(119)}${family}`);
  });
});

describe('toTicketListItem and toTicketDetails', () => {
  it('should give the list row with unread count and last message attachmentCount', () => {
    expect(toTicketListItem({ ...ROW, lastMessageText: 'я'.repeat(150) })).toEqual({
      id: 3,
      title: 'Проблема с заказом',
      topic: 'order_problem',
      status: 'open',
      awaitingStaff: false,
      lastMessageAt: AT.toISOString(),
      createdAt: AT.toISOString(),
      order: { orderId: 12, status: 'in_transit' },
      lastMessage: {
        text: 'я'.repeat(120),
        attachmentCount: 0,
        fromStaff: true,
        createdAt: AT.toISOString(),
      },
      unreadCount: 2,
    });
    expect(
      toTicketListItem({ ...ROW, lastMessageText: null, lastMessageAttachmentCount: 2 })
        .lastMessage,
    ).toEqual({
      text: '',
      attachmentCount: 2,
      fromStaff: true,
      createdAt: AT.toISOString(),
    });
  });

  it('should add short delivery address and closing time to details when order exists', () => {
    const details = toTicketDetails({ ...ROW, status: 'closed', closedAt: AT });
    expect(details.order).toEqual({
      orderId: 12,
      status: 'in_transit',
      deliveryAddress: 'Минск, ул. Ленина, 5, кв. 12',
    });
    expect(details.closedAt).toBe(AT.toISOString());
    expect(
      toTicketDetails({ ...ROW, orderId: null, orderStatus: null, delivery: null }).order,
    ).toBeNull();
  });
});

describe('toTicketMessage', () => {
  it('should name a staff member by first name and support only and author in full', () => {
    const staffMsg = toTicketMessage(STAFF_MESSAGE, AUTHOR_ID);
    expect(staffMsg).toEqual({
      id: 40,
      text: 'Мы проверим',
      createdAt: AT.toISOString(),
      fromStaff: true,
      authorName: 'Анна, поддержка',
      isRead: false,
      attachments: [],
    });
    expect(JSON.stringify(staffMsg)).not.toContain('Секретова');

    const authorMsg = toTicketMessage(
      { ...STAFF_MESSAGE, senderId: AUTHOR_ID, senderFirstName: 'Иван', senderLastName: 'Петров' },
      AUTHOR_ID,
    );
    expect(authorMsg).toMatchObject({ fromStaff: false, authorName: 'Иван Петров' });
  });
});
