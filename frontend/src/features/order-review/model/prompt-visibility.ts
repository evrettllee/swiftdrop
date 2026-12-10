import { matchPath } from 'react-router';
import { APP_ROUTES, ORDER_DETAILS_PATTERN, ORDER_ID_PARAM } from '@/shared/routes';

const ALLOWED_PROMPT_PATHS = [APP_ROUTES.ORDERS, ORDER_DETAILS_PATTERN] as const;

export type OrderPagePromptContext = {
  orderId: number;
  isDelivered: boolean;
  hasReview: boolean;
  isChatScreenOpen: boolean;
};

type PostDeliveryPromptVisibilityInput = {
  pathname: string;
  userId: number | null;
  promptUserId: number | null;
  promptOrderId: number | null;
  visibleReviewSurfaceCount: number;
  orderPageContext: OrderPagePromptContext | null;
};

export function isPostDeliveryPromptRouteAllowed(pathname: string): boolean {
  return ALLOWED_PROMPT_PATHS.some((path) => matchPath({ path, end: true }, pathname) !== null);
}

export function canShowPostDeliveryPrompt({
  pathname,
  userId,
  promptUserId,
  promptOrderId,
  visibleReviewSurfaceCount,
  orderPageContext,
}: PostDeliveryPromptVisibilityInput): boolean {
  if (userId === null || promptOrderId === null || promptUserId !== userId) {
    return false;
  }

  if (visibleReviewSurfaceCount > 0) {
    return false;
  }

  if (matchPath({ path: APP_ROUTES.ORDERS, end: true }, pathname) !== null) {
    return true;
  }

  const orderMatch = matchPath({ path: ORDER_DETAILS_PATTERN, end: true }, pathname);
  if (orderMatch === null) {
    return false;
  }

  const routeOrderId = Number(orderMatch.params[ORDER_ID_PARAM]);
  if (!Number.isInteger(routeOrderId) || routeOrderId !== promptOrderId) {
    return false;
  }

  if (orderPageContext === null || orderPageContext.orderId !== routeOrderId) {
    return false;
  }

  return (
    orderPageContext.isDelivered &&
    !orderPageContext.hasReview &&
    !orderPageContext.isChatScreenOpen
  );
}
