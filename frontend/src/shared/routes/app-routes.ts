export const APP_ROUTES = {
  HOME: '/',
  AUTH: '/auth',
  AUTH_LINK: '/auth/link',
  PROFILE: '/profile',
  SETTINGS: '/settings',
  NOTIFICATIONS: '/notifications',
  ADDRESSES: '/addresses',
  ORDERS: '/orders',
  ORDER_NEW: '/new-order',
  SUPPORT: '/support',
  SUPPORT_TICKET: '/support/:ticketId',
  FORGOT_PASSWORD: '/forgot-password',
  SET_PASSWORD: '/set-password/:token',
  SET_PASSWORD_PAGE: '/set-password/:token?',
  TERMS: '/terms',
  PRIVACY: '/privacy',
  COURIER_WORK: '/courier',
  COURIER_HISTORY: '/courier/history',
  // The router pattern of a finished order of the courier.
  COURIER_HISTORY_ORDER: '/courier/history/:orderId',
  COURIER_PROFILE: '/courier/profile',
  COURIER_SETTINGS: '/courier/settings',
  COURIER_NOTIFICATIONS: '/courier/notifications',
  COURIER_REVIEWS: '/courier/reviews',
  COURIER_VEHICLE: '/courier/vehicle',
  COURIER_SUPPORT: '/courier/support',
  COURIER_SUPPORT_TICKET: '/courier/support/:ticketId',
  MANAGER_ORDERS: '/manager/orders',
  MANAGER_ORDER: '/manager/orders/:orderId',
  MANAGER_MAP: '/manager/map',
  MANAGER_SUPPORT: '/manager/support',
  MANAGER_ZONES: '/manager/zones',
  MANAGER_ZONE_NEW: '/manager/zones/new',
  MANAGER_ZONE: '/manager/zones/:zoneId',
  MANAGER_ZONES_PAGE: '/manager/zones/:zoneId?',
  MANAGER_ZONE_CONTOUR: '/manager/zones/:zoneId/contour',
  MANAGER_ANALYTICS: '/manager/analytics',
  MANAGER_ANALYTICS_COURIERS: '/manager/analytics/couriers',
  MANAGER_PROFILE: '/manager/profile',
  MANAGER_SETTINGS: '/manager/settings',
  MANAGER_NOTIFICATIONS: '/manager/notifications',
  ADMIN: '/admin',
  ADMIN_USERS: '/admin/users',
  ADMIN_USER: '/admin/users/:userId',
  ADMIN_TARIFFS: '/admin/tariffs',
  ADMIN_ANALYTICS: '/admin/analytics',
  ADMIN_PROFILE: '/admin/profile',
  ADMIN_SETTINGS: '/admin/settings',
  ADMIN_NOTIFICATIONS: '/admin/notifications',
} as const;

export const SET_PASSWORD_TOKEN_PARAM = 'token';

// The router pattern of the page of one order and the path to a concrete order.
export const ORDER_ID_PARAM = 'orderId';
export const ORDER_DETAILS_PATTERN = `${APP_ROUTES.ORDERS}/:${ORDER_ID_PARAM}`;

export function getOrderPath(orderId: number): string {
  return `${APP_ROUTES.ORDERS}/${orderId}`;
}

function withSearch(path: string, listSearch: string): string {
  return listSearch === '' ? path : `${path}?${listSearch}`;
}

export function getCourierHistoryPath(listSearch = ''): string {
  return withSearch(APP_ROUTES.COURIER_HISTORY, listSearch);
}

export function getCourierHistoryOrderPath(orderId: number, listSearch = ''): string {
  return withSearch(`${APP_ROUTES.COURIER_HISTORY}/${orderId}`, listSearch);
}

export function getManagerOrderPath(orderId: number): string {
  return `${APP_ROUTES.MANAGER_ORDERS}/${orderId}`;
}

export function getAdminUsersPath(listSearch = ''): string {
  return withSearch(APP_ROUTES.ADMIN_USERS, listSearch);
}

export function getAdminUserPath(userId: number, listSearch = ''): string {
  return withSearch(`${APP_ROUTES.ADMIN_USERS}/${userId}`, listSearch);
}

export const USER_ID_PARAM = 'userId';

export const ZONE_ID_PARAM = 'zoneId';

export function getManagerZonePath(zoneId: number): string {
  return `${APP_ROUTES.MANAGER_ZONES}/${zoneId}`;
}

export function getManagerZoneContourPath(zoneId: number): string {
  return `${getManagerZonePath(zoneId)}/contour`;
}

export const MANAGER_TICKET_PARAM = 'ticket';

export function getManagerTicketPath(ticketId: number): string {
  return `${APP_ROUTES.MANAGER_SUPPORT}?${new URLSearchParams({ [MANAGER_TICKET_PARAM]: String(ticketId) })}`;
}

export const SUPPORT_TICKET_PARAM = 'ticketId';
export const SUPPORT_NEW_PARAM = 'new';
export const SUPPORT_NEW_VALUE = '1';
export const SUPPORT_ORDER_PARAM = 'orderId';

export function getSupportTicketPath(supportPath: string, ticketId: number): string {
  return `${supportPath}/${ticketId}`;
}

export function getNewTicketPath(supportPath: string, orderId: number | null): string {
  const search = new URLSearchParams({ [SUPPORT_NEW_PARAM]: SUPPORT_NEW_VALUE });

  if (orderId !== null) {
    search.set(SUPPORT_ORDER_PARAM, String(orderId));
  }

  return `${supportPath}?${search.toString()}`;
}

// The router pattern for every address that matches no page.
export const CATCH_ALL_ROUTE = '*';
