import { APP_ROUTES, LANDING_SIGN_UP_ROUTE, ROLE_HOME_ROUTE } from '@/shared/routes';
import { AUTH_STATUS, useAuthStore } from '@/shared/session';
import { LinkButton } from '@/shared/ui/button';
import { PUBLIC_CHROME_TEXTS } from './navigation';

type AuthActionsProps = {
  stacked?: boolean;
};

export function AuthActions({ stacked = false }: AuthActionsProps) {
  const user = useAuthStore((state) => state.user);
  const status = useAuthStore((state) => state.status);

  const signIn = (
    <LinkButton variant={stacked ? 'secondary' : 'text'} to={APP_ROUTES.AUTH} fullWidth={stacked}>
      {PUBLIC_CHROME_TEXTS.SIGN_IN}
    </LinkButton>
  );
  const signUp = (
    <LinkButton to={LANDING_SIGN_UP_ROUTE} fullWidth={stacked}>
      {PUBLIC_CHROME_TEXTS.SIGN_UP}
    </LinkButton>
  );

  if (status === AUTH_STATUS.LOADING) {
    return null;
  }

  return (
    <>
      {stacked ? null : <span aria-hidden="true" className="hidden h-5 w-px bg-border lg:block" />}
      {user === null ? (
        <>
          {stacked ? signUp : signIn}
          {stacked ? signIn : signUp}
        </>
      ) : (
        <LinkButton to={ROLE_HOME_ROUTE[user.role]} fullWidth={stacked}>
          {PUBLIC_CHROME_TEXTS.PROFILE}
        </LinkButton>
      )}
    </>
  );
}
