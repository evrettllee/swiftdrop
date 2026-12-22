import { type APIRequestContext, type Browser, expect } from '@playwright/test';
import {
  API_BASE_PATH,
  CSRF_HEADER_NAME,
  CSRF_HEADER_VALUE,
} from '../../src/shared/api/request-config';
import { MANAGER_STORAGE_STATE_PATH } from './stand';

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
): Promise<void> {
  const ctx = await browser.newContext({ storageState: MANAGER_STORAGE_STATE_PATH });
  try {
    for (const text of texts) {
      const res = await ctx.request.post(
        `${API_BASE_PATH}/manager/support/tickets/${ticketId}/messages`,
        { headers: { [CSRF_HEADER_NAME]: CSRF_HEADER_VALUE }, data: { text } },
      );
      expect(res.ok(), await res.text()).toBe(true);
    }
  } finally {
    await ctx.close();
  }
}

export async function managerPostStandMessage(
  browser: Browser,
  ticketId: number,
  text: string,
): Promise<void> {
  await managerPostStandMessages(browser, ticketId, [text]);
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
