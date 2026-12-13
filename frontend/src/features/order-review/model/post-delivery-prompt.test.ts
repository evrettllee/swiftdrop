import { expect, test } from '@playwright/test';
import { APP_ROUTES, getOrderPath, getSupportTicketPath } from '@/shared/routes';
import {
  dismissPostDeliveryPrompt,
  enqueuePostDeliveryPrompt,
  isPromptDismissed,
  registerVisibleReviewSurface,
  resetPostDeliveryPromptState,
  setOrderPagePromptContext,
  usePostDeliveryPromptStore,
} from './post-delivery-prompt';
import { canShowPostDeliveryPrompt, isPostDeliveryPromptRouteAllowed } from './prompt-visibility';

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

test('should allow prompt only on orders list and eligible delivered order page without duplicating forms', () => {
  expect(isPostDeliveryPromptRouteAllowed(APP_ROUTES.ORDERS)).toBe(true);
  expect(isPostDeliveryPromptRouteAllowed(getOrderPath(48213))).toBe(true);
  for (const excludedRoute of [
    APP_ROUTES.ORDER_NEW,
    APP_ROUTES.ADDRESSES,
    APP_ROUTES.SUPPORT,
    getSupportTicketPath(APP_ROUTES.SUPPORT, 12),
    APP_ROUTES.PROFILE,
    APP_ROUTES.SETTINGS,
    APP_ROUTES.NOTIFICATIONS,
  ]) {
    expect(isPostDeliveryPromptRouteAllowed(excludedRoute)).toBe(false);
  }

  expect(
    canShowPostDeliveryPrompt({
      pathname: APP_ROUTES.ORDERS,
      userId: 7,
      promptUserId: 7,
      promptOrderId: 48213,
      visibleReviewSurfaceCount: 0,
      orderPageContext: null,
    }),
  ).toBe(true);

  expect(
    canShowPostDeliveryPrompt({
      pathname: APP_ROUTES.ORDERS,
      userId: 7,
      promptUserId: 7,
      promptOrderId: 48213,
      visibleReviewSurfaceCount: 1,
      orderPageContext: null,
    }),
  ).toBe(false);

  expect(
    canShowPostDeliveryPrompt({
      pathname: getOrderPath(48213),
      userId: 7,
      promptUserId: 7,
      promptOrderId: 48213,
      visibleReviewSurfaceCount: 0,
      orderPageContext: {
        orderId: 48213,
        isDelivered: true,
        hasReview: false,
        isChatScreenOpen: false,
      },
    }),
  ).toBe(true);

  expect(
    canShowPostDeliveryPrompt({
      pathname: getOrderPath(48213),
      userId: 7,
      promptUserId: 7,
      promptOrderId: 48213,
      visibleReviewSurfaceCount: 1,
      orderPageContext: {
        orderId: 48213,
        isDelivered: true,
        hasReview: false,
        isChatScreenOpen: false,
      },
    }),
  ).toBe(false);

  expect(
    canShowPostDeliveryPrompt({
      pathname: getOrderPath(48213),
      userId: 7,
      promptUserId: 7,
      promptOrderId: 48213,
      visibleReviewSurfaceCount: 0,
      orderPageContext: {
        orderId: 48213,
        isDelivered: false,
        hasReview: false,
        isChatScreenOpen: false,
      },
    }),
  ).toBe(false);

  expect(
    canShowPostDeliveryPrompt({
      pathname: getOrderPath(99999),
      userId: 7,
      promptUserId: 7,
      promptOrderId: 48213,
      visibleReviewSurfaceCount: 0,
      orderPageContext: {
        orderId: 99999,
        isDelivered: true,
        hasReview: false,
        isChatScreenOpen: false,
      },
    }),
  ).toBe(false);
});

test('should track active review surface registration and order context cleanly', () => {
  resetPostDeliveryPromptState();
  const unregister = registerVisibleReviewSurface();
  expect(usePostDeliveryPromptStore.getState().visibleReviewSurfaceCount).toBe(1);
  unregister();
  expect(usePostDeliveryPromptStore.getState().visibleReviewSurfaceCount).toBe(0);

  setOrderPagePromptContext({
    orderId: 48213,
    isDelivered: true,
    hasReview: false,
    isChatScreenOpen: false,
  });
  expect(usePostDeliveryPromptStore.getState().orderPageContext?.orderId).toBe(48213);
  setOrderPagePromptContext(null);
  expect(usePostDeliveryPromptStore.getState().orderPageContext).toBeNull();
});
