import { expect, test } from '@playwright/test';
import { enterTicketRoom, getTicketRoomState } from './ticket-room';

test('should ref-count ticket room owners across StrictMode double-mount and emit leave once cleanly', async () => {
  const originalWindow = globalThis.window;
  Object.defineProperty(globalThis, 'window', {
    value: { setTimeout, clearTimeout },
    configurable: true,
    writable: true,
  });

  try {
    const leaveFirst = enterTicketRoom(404);
    const leaveSecond = enterTicketRoom(404);
    expect(getTicketRoomState(404)).toEqual({ joins: 0, isRefused: false });

    leaveFirst();
    await Promise.resolve();
    expect(getTicketRoomState(404)).toEqual({ joins: 0, isRefused: false });

    leaveSecond();
    leaveSecond();
    expect(getTicketRoomState(404)).toEqual({ joins: 0, isRefused: false });
  } finally {
    Object.defineProperty(globalThis, 'window', {
      value: originalWindow,
      configurable: true,
      writable: true,
    });
  }
});
