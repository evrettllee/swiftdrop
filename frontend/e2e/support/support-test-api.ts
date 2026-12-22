import { type APIRequestContext, type Browser, expect } from '@playwright/test';
import {
  API_BASE_PATH,
  CSRF_HEADER_NAME,
  CSRF_HEADER_VALUE,
} from '../../src/shared/api/request-config';
import { withStandManagerContext } from './manager/stand-manager';

export async function createStandTicket(
  request: APIRequestContext,
  subject: string,
  message: string,
): Promise<number> {
  const res = await request.post(`${API_BASE_PATH}/support/tickets`, {
    headers: { [CSRF_HEADER_NAME]: CSRF_HEADER_VALUE },
    data: { topic: 'other', subject, message },
  });
  expect(res.ok(), await res.text()).toBe(true);
  return ((await res.json()) as { id: number }).id;
}

export async function managerPostStandMessages(
  browser: Browser,
  ticketId: number,
  texts: readonly string[],
  options: { closeTicket?: boolean } = {},
): Promise<void> {
  await withStandManagerContext(browser, async (request) => {
    for (const text of texts) {
      const res = await request.post(
        `${API_BASE_PATH}/manager/support/tickets/${ticketId}/messages`,
        { headers: { [CSRF_HEADER_NAME]: CSRF_HEADER_VALUE }, data: { text } },
      );
      expect(res.ok(), await res.text()).toBe(true);
    }

    if (options.closeTicket) {
      const closed = await request.post(
        `${API_BASE_PATH}/manager/support/tickets/${ticketId}/close`,
        { headers: { [CSRF_HEADER_NAME]: CSRF_HEADER_VALUE } },
      );
      expect(closed.ok(), await closed.text()).toBe(true);
    }
  });
}

export async function managerPostStandMessage(
  browser: Browser,
  ticketId: number,
  text: string,
  options: { closeTicket?: boolean } = {},
): Promise<void> {
  await managerPostStandMessages(browser, ticketId, [text], options);
}

export function createDeferred<T>(): {
  promise: Promise<T>;
  resolve: (value: T) => void;
} {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((res) => {
    resolve = res;
  });
  return { promise, resolve };
}
