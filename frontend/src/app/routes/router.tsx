import { lazy, Suspense } from 'react';
import { createBrowserRouter, Outlet } from 'react-router';
import { ErrorPage } from '@/pages/error';
import { NotFoundPage } from '@/pages/not-found';
import { APP_ROUTES, CATCH_ALL_ROUTE } from '@/shared/routes';
import { PageLoader } from '@/shared/ui/page-loader';
import { adminRoutes } from './admin-routes';
import { clientRoutes } from './client-routes';
import { courierRoutes } from './courier-routes';
import { GuestRoute } from './GuestRoute';
import { managerRoutes } from './manager-routes';
import { PendingCheckoutRoute } from './PendingCheckoutRoute';

// Pages load on demand so that Leaflet and other page-only code stay out of the entry chunk.
// The lazy components are created inline: named ones here would break Fast Refresh for this module.
// Error pages stay eager: they must render even when a page chunk fails to load.
export const router = createBrowserRouter([
  {
    // A root without its own layout: it catches errors thrown while rendering any page below
    // and shows the loader while a lazy page chunk is being fetched.
    element: (
      <Suspense fallback={<PageLoader />}>
        <Outlet />
      </Suspense>
    ),
    errorElement: <ErrorPage />,
    children: [
      {
        element: <PendingCheckoutRoute />,
        children: [
          {
            Component: lazy(() =>
              import('../layouts/public-layout/PublicLayout').then((module) => ({
                default: module.PublicLayout,
              })),
            ),
            children: [
              {
                path: APP_ROUTES.HOME,
                Component: lazy(() =>
                  import('@/pages/landing').then((module) => ({
                    default: module.LandingPage,
                  })),
                ),
              },
            ],
          },
          {
            element: <GuestRoute />,
            children: [
              {
                path: APP_ROUTES.AUTH,
                Component: lazy(() =>
                  import('@/pages/auth').then((module) => ({
                    default: module.AuthPage,
                  })),
                ),
              },
              {
                path: APP_ROUTES.AUTH_LINK,
                Component: lazy(() =>
                  import('@/pages/auth-link').then((module) => ({
                    default: module.AuthLinkPage,
                  })),
                ),
              },
            ],
          },
          clientRoutes,
          courierRoutes,
          managerRoutes,
          adminRoutes,
          {
            path: APP_ROUTES.SET_PASSWORD_PAGE,
            Component: lazy(() =>
              import('@/pages/set-password').then((module) => ({
                default: module.SetPasswordPage,
              })),
            ),
          },
          {
            path: APP_ROUTES.FORGOT_PASSWORD,
            Component: lazy(() =>
              import('@/pages/forgot-password').then((module) => ({
                default: module.ForgotPasswordPage,
              })),
            ),
          },
        ],
      },
      {
        Component: lazy(() =>
          import('../layouts/public-layout/PublicLayout').then((module) => ({
            default: module.PublicLayout,
          })),
        ),
        children: [
          {
            path: APP_ROUTES.TERMS,
            Component: lazy(() =>
              import('@/pages/legal').then((module) => ({
                default: module.TermsPage,
              })),
            ),
          },
          {
            path: APP_ROUTES.PRIVACY,
            Component: lazy(() =>
              import('@/pages/legal').then((module) => ({
                default: module.PrivacyPage,
              })),
            ),
          },
        ],
      },
      { path: CATCH_ALL_ROUTE, element: <NotFoundPage /> },
    ],
  },
]);
