import type { Page } from '@playwright/test';
import { NOTIFICATIONS_API_PATHS } from '../../src/shared/api/endpoints/notification';
import { API_BASE_PATH, HTTP_METHOD } from '../../src/shared/api/request-config';
import type { Role } from '../../src/shared/session/auth-user';
import { type AppSocketStub, stubAppSocket } from './app-socket';
import { openRoleCabinet } from './collapsible-sidebar';
import type { RawNotification } from './notifications-fixtures';
import { filterStubItems } from './notifications-query';

export {
  buildSampleItemsForRole,
  makeRawNotification,
  type RawNotification,
  ROLE_NOTIFICATIONS_ROUTES,
  ROLE_START_ROUTES,
} from './notifications-fixtures';

export type NotificationsStubState = {
  items: RawNotification[];
  socket: AppSocketStub;
  listDelayMs: number;
  failNextList: boolean;
  failNextLoadMore: boolean;
  failNextMarkRead: boolean;
  failNextMarkSelected: boolean;
  failNextMarkAll: boolean;
};

export async function setupNotificationsStub(
  page: Page,
  role: Role,
  initialItems: RawNotification[],
): Promise<NotificationsStubState> {
  await openRoleCabinet(page, role);
  const socket = await stubAppSocket(page);
  const state: NotificationsStubState = {
    items: initialItems.map((item) => ({ ...item })),
    socket,
    listDelayMs: 0,
    failNextList: false,
    failNextLoadMore: false,
    failNextMarkRead: false,
    failNextMarkSelected: false,
    failNextMarkAll: false,
  };

  await page.route(`**${API_BASE_PATH}${NOTIFICATIONS_API_PATHS.UNREAD_COUNT}`, (route) =>
    route.fulfill({ json: { unreadCount: state.items.filter((item) => !item.isRead).length } }),
  );

  await page.route(`**${API_BASE_PATH}${NOTIFICATIONS_API_PATHS.READ_SELECTED}`, (route) => {
    if (route.request().method() !== HTTP_METHOD.PATCH) {
      return route.fallback();
    }
    if (state.failNextMarkSelected) {
      return route.fulfill({ status: 500, json: { message: 'Не удалось отметить выбранные' } });
    }
    const rawBody = route.request().postDataJSON() as { notificationIds?: number[] } | null;
    const requested = new Set(rawBody?.notificationIds ?? []);
    const readAt = new Date().toISOString();
    const updatedIds: number[] = [];
    state.items = state.items.map((item) => {
      if (!requested.has(item.notificationId) || item.isRead) {
        return item;
      }
      updatedIds.push(item.notificationId);
      return { ...item, isRead: true, readAt };
    });
    return route.fulfill({ json: { updatedIds, updatedCount: updatedIds.length, readAt } });
  });

  await page.route(`**${API_BASE_PATH}${NOTIFICATIONS_API_PATHS.READ_ALL}`, (route) => {
    if (route.request().method() !== HTTP_METHOD.PATCH) {
      return route.fallback();
    }
    if (state.failNextMarkAll) {
      return route.fulfill({ status: 500, json: { message: 'Ошибка сервера' } });
    }
    const readAt = new Date().toISOString();
    let updatedCount = 0;
    state.items = state.items.map((item) => {
      if (item.isRead) {
        return item;
      }
      updatedCount += 1;
      return { ...item, isRead: true, readAt };
    });
    return route.fulfill({ json: { updatedCount, readAt } });
  });

  await page.route(
    new RegExp(`${API_BASE_PATH}${NOTIFICATIONS_API_PATHS.ROOT}/\\d+/read$`),
    (route) => {
      if (route.request().method() !== HTTP_METHOD.PATCH) {
        return route.fallback();
      }
      if (state.failNextMarkRead) {
        return route.fulfill({ status: 500, json: { message: 'Ошибка отметки прочтения' } });
      }
      const match = /\/(\d+)\/read$/.exec(route.request().url());
      const id = Number(match?.[1] ?? 0);
      const found = state.items.find((item) => item.notificationId === id);
      if (found === undefined) {
        return route.fulfill({ status: 404, json: { message: 'Уведомление не найдено' } });
      }
      const readAt = found.readAt ?? new Date().toISOString();
      found.isRead = true;
      found.readAt = readAt;
      return route.fulfill({ json: found });
    },
  );

  await page.route(`**${API_BASE_PATH}${NOTIFICATIONS_API_PATHS.ROOT}?*`, async (route) => {
    if (state.listDelayMs > 0) {
      await new Promise((resolve) => setTimeout(resolve, state.listDelayMs));
    }
    const url = new URL(route.request().url());
    const limit = Number(url.searchParams.get('limit') ?? 20);
    const cursor = url.searchParams.get('cursor');
    const offset = cursor === null ? 0 : Number(cursor);
    if (offset === 0 && state.failNextList) {
      return route.fulfill({ status: 500, json: { message: 'Сервис уведомлений недоступен' } });
    }
    if (offset > 0 && state.failNextLoadMore) {
      return route.fulfill({ status: 500, json: { message: 'Не удалось догрузить страницу' } });
    }
    const filtered = filterStubItems(state.items, url.searchParams);
    const slice = filtered.slice(offset, offset + limit);
    const nextOffset = offset + slice.length;
    return route.fulfill({
      json: {
        items: slice,
        nextCursor: nextOffset < filtered.length ? String(nextOffset) : null,
        total: filtered.length,
      },
    });
  });

  return state;
}
