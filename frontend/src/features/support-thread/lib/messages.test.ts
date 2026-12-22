import { expect, test } from '@playwright/test';
import type { SupportMessage } from '@/shared/support-api';
import { mergeFirstSupportPage } from './messages';

function makeMessage(id: number): SupportMessage {
  return {
    id,
    fromStaff: true,
    authorName: 'Менеджер',
    text: `Сообщение ${id}`,
    isRead: false,
    createdAt: new Date('2026-12-08T00:00:00.000Z'),
    attachments: [],
  };
}

test('should merge incoming first page and preserve existing cursor when no gap exists', () => {
  const result = mergeFirstSupportPage(
    [makeMessage(1), makeMessage(2)],
    'cursor-old',
    true,
    [makeMessage(2), makeMessage(3)],
    'cursor-new',
  );

  expect(result.items.map((m) => m.id)).toEqual([1, 2, 3]);
  expect(result.nextCursor).toBe('cursor-old');
});

test('should reset stale messages and cursor when a multi-page gap occurs during reconnect', () => {
  const result = mergeFirstSupportPage(
    [makeMessage(1), makeMessage(2)],
    'cursor-stale',
    true,
    [makeMessage(11), makeMessage(12)],
    'cursor-fresh',
  );

  expect(result.items.map((m) => m.id)).toEqual([11, 12]);
  expect(result.nextCursor).toBe('cursor-fresh');
});

test('should keep newer live support message and reset cursor when HTTP page arrives after gap', () => {
  const result = mergeFirstSupportPage(
    [makeMessage(1), makeMessage(2), makeMessage(51)],
    'cursor-stale',
    true,
    [makeMessage(40), makeMessage(41)],
    'cursor-40',
    2,
  );

  expect(result.items.map((m) => m.id)).toEqual([40, 41, 51]);
  expect(result.nextCursor).toBe('cursor-40');
});
