import type { TicketMessageRow } from '../types/support.types';
import { toTicketMessage } from './support.mapper';

const AT = new Date('2026-10-30T10:00:00.000Z');
const BASE_MESSAGE: TicketMessageRow = {
  messageId: 40,
  ticketId: 3,
  senderId: 99,
  content: null,
  sentAt: AT,
  isRead: false,
  senderFirstName: 'Анна',
  senderLastName: 'Секретова',
  attachments: [
    {
      attachmentId: 12,
      messageId: 40,
      position: 1,
      mimeType: 'image/png',
      sizeBytes: 2048,
      width: 800,
      height: 600,
    },
    {
      attachmentId: 11,
      messageId: 40,
      position: 0,
      mimeType: 'image/jpeg',
      sizeBytes: 1024,
      width: 640,
      height: 480,
    },
  ],
};

describe('toTicketMessage attachment mapping', () => {
  it('should map ordered viewer-specific attachment URLs for author and staff', () => {
    const forAuthor = toTicketMessage(BASE_MESSAGE, 7, 'author');
    const forStaff = toTicketMessage(BASE_MESSAGE, 7, 'staff');

    expect(forAuthor.text).toBe('');
    expect(forAuthor.attachments).toEqual([
      {
        id: 11,
        url: '/api/support/tickets/3/messages/40/attachments/11',
        mimeType: 'image/jpeg',
        sizeBytes: 1024,
        width: 640,
        height: 480,
      },
      {
        id: 12,
        url: '/api/support/tickets/3/messages/40/attachments/12',
        mimeType: 'image/png',
        sizeBytes: 2048,
        width: 800,
        height: 600,
      },
    ]);
    expect(forStaff.attachments.map((item) => item.url)).toEqual([
      '/api/manager/support/tickets/3/messages/40/attachments/11',
      '/api/manager/support/tickets/3/messages/40/attachments/12',
    ]);
  });
});
