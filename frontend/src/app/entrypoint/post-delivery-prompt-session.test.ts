import { expect, test } from '@playwright/test';
import { dismissPostDeliveryPrompt, isPromptDismissed } from '@/features/order-review';
import { AUTH_STATUS, ROLE, useAuthStore } from '@/shared/session';
import { bindPostDeliveryPromptToSession } from './post-delivery-prompt-session';

function makeClient(userId: number) {
  return {
    userId,
    firstName: 'Анна',
    lastName: 'Клиент',
    email: `c${userId}@example.com`,
    phone: null,
    role: ROLE.CLIENT,
    emailVerified: true,
    avatarUrl: null,
  };
}

test('should reset post-delivery prompt memory when user signs out or switches account', () => {
  useAuthStore.setState({ user: makeClient(1), status: AUTH_STATUS.AUTHENTICATED });
  const stop = bindPostDeliveryPromptToSession();

  try {
    dismissPostDeliveryPrompt(1, 55);
    expect(isPromptDismissed(1, 55)).toBe(true);

    useAuthStore.setState({ user: makeClient(2), status: AUTH_STATUS.AUTHENTICATED });
    expect(isPromptDismissed(1, 55)).toBe(false);

    dismissPostDeliveryPrompt(2, 66);
    expect(isPromptDismissed(2, 66)).toBe(true);

    useAuthStore.setState({ user: null, status: AUTH_STATUS.GUEST });
    expect(isPromptDismissed(2, 66)).toBe(false);
  } finally {
    stop();
    useAuthStore.setState({ user: null, status: AUTH_STATUS.GUEST });
  }
});
