import { lazy } from 'react';
import type { RouteObject } from 'react-router';
import { APP_ROUTES, ORDER_DETAILS_PATTERN } from '@/shared/routes';
import { ROLE } from '@/shared/session';
import { ProtectedRoute } from './ProtectedRoute';

export const clientRoutes: RouteObject = {
  element: <ProtectedRoute roles={[ROLE.CLIENT]} />,
  children: [
    {
      Component: lazy(() =>
        import('../layouts/client-layout/ClientLayout').then((module) => ({
          default: module.ClientLayout,
        })),
      ),
      children: [
        {
          path: APP_ROUTES.ORDERS,
          Component: lazy(() =>
            import('@/pages/orders').then((module) => ({
              default: module.OrdersPage,
            })),
          ),
        },
        {
          path: ORDER_DETAILS_PATTERN,
          Component: lazy(() =>
            import('@/pages/order').then((module) => ({
              default: module.OrderPage,
            })),
          ),
        },
        {
          path: APP_ROUTES.ORDER_NEW,
          Component: lazy(() =>
            import('@/pages/checkout').then((module) => ({
              default: module.CheckoutPage,
            })),
          ),
        },
        {
          path: APP_ROUTES.ADDRESSES,
          Component: lazy(() =>
            import('@/pages/addresses').then((module) => ({
              default: module.AddressesPage,
            })),
          ),
        },
        {
          path: APP_ROUTES.SUPPORT,
          Component: lazy(() =>
            import('@/pages/support').then((module) => ({
              default: module.SupportPage,
            })),
          ),
        },
        {
          path: APP_ROUTES.SUPPORT_TICKET,
          Component: lazy(() =>
            import('@/pages/support').then((module) => ({
              default: module.SupportTicketPage,
            })),
          ),
        },
        {
          path: APP_ROUTES.PROFILE,
          Component: lazy(() =>
            import('@/pages/profile').then((module) => ({
              default: module.ProfilePage,
            })),
          ),
        },
        {
          path: APP_ROUTES.SETTINGS,
          Component: lazy(() =>
            import('@/pages/settings').then((module) => ({
              default: module.SettingsPage,
            })),
          ),
        },
        {
          path: APP_ROUTES.NOTIFICATIONS,
          Component: lazy(() =>
            import('@/pages/account/notifications').then((module) => ({
              default: module.NotificationsPage,
            })),
          ),
        },
      ],
    },
  ],
};
