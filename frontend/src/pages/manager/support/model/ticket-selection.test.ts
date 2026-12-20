import { expect, test } from '@playwright/test';
import { SUPPORT_TICKET_STATUS, TICKET_TOPIC } from '@/shared/staff-api';
import { SUPPORT_AUTHOR_ROLE, SUPPORT_VIEW, type SupportTicket } from '@/shared/support-api';
import { SUPPORT_PARAMS_CONFIG, type SupportParams } from '../config/params';
import {
  shouldClearSelectedTicket,
  supportFilterSignature,
  ticketMatchesStructuredFilters,
} from './ticket-selection';

function makeTicket(overrides: Partial<SupportTicket> = {}): SupportTicket {
  return {
    id: 91,
    title: 'Вопрос по заказу',
    topic: TICKET_TOPIC.ORDER_PROBLEM,
    status: SUPPORT_TICKET_STATUS.OPEN,
    awaitingStaff: true,
    lastMessageAt: new Date('2026-06-15T10:00:00Z'),
    createdAt: new Date('2026-06-15T09:00:00Z'),
    waitingSec: 600,
    author: {
      userId: 5,
      name: 'Анна',
      role: SUPPORT_AUTHOR_ROLE.CLIENT,
      phone: '+375291112233',
      avatarUrl: null,
    },
    order: null,
    lastMessage: null,
    closedAt: null,
    closedBy: null,
    ...overrides,
  };
}

function makeParams(overrides: Partial<SupportParams> = {}): SupportParams {
  return { ...SUPPORT_PARAMS_CONFIG.defaults, ...overrides };
}

test('should keep filter signature stable across pagination and sorting changes', () => {
  const base = supportFilterSignature(makeParams());
  expect(supportFilterSignature(makeParams({ page: 3, limit: 50, sort: null }))).toBe(base);
  expect(supportFilterSignature(makeParams({ view: SUPPORT_VIEW.CLOSED }))).not.toBe(base);
  expect(supportFilterSignature(makeParams({ role: SUPPORT_AUTHOR_ROLE.COURIER }))).not.toBe(base);
  expect(supportFilterSignature(makeParams({ q: 'а' }))).toBe(base);
  expect(supportFilterSignature(makeParams({ q: 'Анна' }))).not.toBe(base);
});

test('should evaluate structured filters accurately against ticket status, role, topic, and period', () => {
  const ticket = makeTicket();
  expect(ticketMatchesStructuredFilters(ticket, makeParams())).toBe(true);
  expect(ticketMatchesStructuredFilters(ticket, makeParams({ view: SUPPORT_VIEW.CLOSED }))).toBe(
    false,
  );
  expect(
    ticketMatchesStructuredFilters(ticket, makeParams({ role: SUPPORT_AUTHOR_ROLE.COURIER })),
  ).toBe(false);
  expect(
    ticketMatchesStructuredFilters(ticket, makeParams({ topic: [TICKET_TOPIC.PAYMENT] })),
  ).toBe(false);
  expect(
    ticketMatchesStructuredFilters(ticket, makeParams({ from: '2026-06-16', to: '2026-06-16' })),
  ).toBe(false);
});

test('should clear incompatible or empty selections while preserving loading, errored, direct-link, and multi-page selections', () => {
  const openClientTicket = makeTicket();
  const closedTicket = makeTicket({
    id: 93,
    status: SUPPORT_TICKET_STATUS.CLOSED,
    awaitingStaff: false,
  });

  expect(
    shouldClearSelectedTicket({
      selectedId: 91,
      values: makeParams({ view: SUPPORT_VIEW.CLOSED }),
      listData: { items: [closedTicket], total: 1, page: 1, limit: 20, until: null },
      listLoading: false,
      listError: null,
      selectedTicket: openClientTicket,
      isPinnedDirectLink: false,
    }),
  ).toBe(true);

  expect(
    shouldClearSelectedTicket({
      selectedId: 91,
      values: makeParams(),
      listData: { items: [], total: 0, page: 1, limit: 20, until: null },
      listLoading: false,
      listError: null,
      selectedTicket: openClientTicket,
      isPinnedDirectLink: false,
    }),
  ).toBe(true);

  expect(
    shouldClearSelectedTicket({
      selectedId: 91,
      values: makeParams(),
      listData: { items: [], total: 0, page: 1, limit: 20, until: null },
      listLoading: true,
      listError: null,
      selectedTicket: openClientTicket,
      isPinnedDirectLink: false,
    }),
  ).toBe(false);

  expect(
    shouldClearSelectedTicket({
      selectedId: 93,
      values: makeParams({ view: SUPPORT_VIEW.AWAITING }),
      listData: { items: [openClientTicket], total: 1, page: 1, limit: 20, until: null },
      listLoading: false,
      listError: null,
      selectedTicket: closedTicket,
      isPinnedDirectLink: true,
    }),
  ).toBe(false);

  expect(
    shouldClearSelectedTicket({
      selectedId: 91,
      values: makeParams({ view: SUPPORT_VIEW.AWAITING, page: 2 }),
      listData: { items: [makeTicket({ id: 92 })], total: 25, page: 2, limit: 20, until: null },
      listLoading: false,
      listError: null,
      selectedTicket: openClientTicket,
      isPinnedDirectLink: false,
    }),
  ).toBe(false);
});
