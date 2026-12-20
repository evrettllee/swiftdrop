import { expect, test } from '@playwright/test';
import { supportTicketSchema } from './support-tickets';

const AT = '2026-12-01T10:00:00.000Z';

function payload(avatarUrl?: string | null) {
  return {
    id: 7,
    title: 'Вопрос',
    topic: 'other',
    status: 'open',
    awaitingStaff: true,
    lastMessageAt: AT,
    createdAt: AT,
    waitingSec: 12,
    author: {
      userId: 5,
      name: 'Иван Петров',
      role: 'client',
      phone: '+375291234567',
      ...(avatarUrl === undefined ? {} : { avatarUrl }),
    },
    order: null,
    lastMessage: null,
    closedAt: null,
    closedBy: null,
  };
}

test('should parse author avatarUrl as string, null or omitted', () => {
  expect(
    supportTicketSchema.parse(payload('/api/manager/support/tickets/7/author/avatar?v=9')).author
      .avatarUrl,
  ).toBe('/api/manager/support/tickets/7/author/avatar?v=9');
  expect(supportTicketSchema.parse(payload(null)).author.avatarUrl).toBeNull();
  expect(supportTicketSchema.parse(payload()).author.avatarUrl).toBeNull();
});
