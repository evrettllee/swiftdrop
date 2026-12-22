import { type ReactNode, useEffect, useRef } from 'react';
import { Navigate, Outlet, useNavigate } from 'react-router';
import { ForbiddenPage } from '@/pages/forbidden';
import { APP_ROUTES, ROLE_HOME_ROUTE } from '@/shared/routes';
import { AUTH_STATUS, type Role, useAuthStore } from '@/shared/session';
import { PageLoader } from '@/shared/ui/page-loader';

type ProtectedRouteProps = {
  roles?: Role[];
};

export function ProtectedRoute({ roles }: ProtectedRouteProps) {
  const status = useAuthStore((state) => state.status);
  const user = useAuthStore((state) => state.user);
  const navigate = useNavigate();
  const prevUserIdRef = useRef<number | null>(null);
  const currentUserId = status === AUTH_STATUS.AUTHENTICATED ? (user?.userId ?? null) : null;

  useEffect(() => {
    const prevUserId = prevUserIdRef.current;
    prevUserIdRef.current = currentUserId;
    if (
      prevUserId !== null &&
      currentUserId !== null &&
      prevUserId !== currentUserId &&
      user !== null
    ) {
      void navigate(ROLE_HOME_ROUTE[user.role], { replace: true });
    }
  }, [currentUserId, user, navigate]);

  let content: ReactNode = user === null ? null : <Outlet key={user.userId} />;

  if (status === AUTH_STATUS.LOADING) {
    content = <PageLoader />;
  } else if (user === null) {
    content = <Navigate to={APP_ROUTES.AUTH} replace />;
  } else if (roles !== undefined && !roles.includes(user.role)) {
    content = <ForbiddenPage />;
  }

  return content;
}
