import { expect, test } from '@playwright/test';
import { SOCKET_EVENTS } from './socket-events';
import { SUPPORT_EVENT_SCHEMAS } from './support-events';

test('should preserve message attachments on realtime support:message events', () => {
  const parsed = SUPPORT_EVENT_SCHEMAS[SOCKET_EVENTS.SUPPORT_MESSAGE].parse({
    ticketId: 12,
    message: {
      id: 77,
      text: '',
      createdAt: '2026-10-26T12:30:00.000Z',
      fromStaff: true,
      authorName: 'Елена, поддержка',
      isRead: false,
      attachments: [
        {
          id: 501,
          url: '/api/support/tickets/12/attachments/501',
          mimeType: 'image/webp',
          sizeBytes: 2048,
          width: 400,
          height: 300,
        },
      ],
    },
  });

  expect(parsed.ticketId).toBe(12);
  expect(parsed.message.attachments).toHaveLength(1);
  expect(parsed.message.attachments[0]?.url).toBe('/api/support/tickets/12/attachments/501');

  const withoutField = SUPPORT_EVENT_SCHEMAS[SOCKET_EVENTS.SUPPORT_MESSAGE].parse({
    ticketId: 12,
    message: {
      id: 78,
      text: 'Ответ',
      createdAt: '2026-10-26T12:31:00.000Z',
      fromStaff: false,
      authorName: 'Анна Кравец',
      isRead: false,
    },
  });

  expect(withoutField.message.attachments).toEqual([]);
});
