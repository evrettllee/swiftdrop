import { expect, test } from '@playwright/test';
import {
  dismissPostDeliveryPrompt,
  enqueuePostDeliveryPrompt,
  isPromptDismissed,
  resetPostDeliveryPromptState,
  usePostDeliveryPromptStore,
} from './post-delivery-prompt';

test('should enqueue undismissed delivered order and remember dismissal per user', () => {
  resetPostDeliveryPromptState();
  enqueuePostDeliveryPrompt(7, 48213);

  expect(usePostDeliveryPromptStore.getState()).toMatchObject({ userId: 7, orderId: 48213 });
  expect(isPromptDismissed(7, 48213)).toBe(false);

  dismissPostDeliveryPrompt(7, 48213);
  expect(usePostDeliveryPromptStore.getState().orderId).toBeNull();

  enqueuePostDeliveryPrompt(7, 48213);
  expect(usePostDeliveryPromptStore.getState().orderId).toBeNull();
});
