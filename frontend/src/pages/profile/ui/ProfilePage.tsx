import { SignOutIcon } from '@phosphor-icons/react';
import { ICON_SIZE, ICON_WEIGHT } from '@/shared/config';
import { useAuthStore } from '@/shared/session';
import { Button } from '@/shared/ui/button';
import { PageTitle } from '@/shared/ui/page-title';
import { ThemeToggle } from '@/shared/ui/theme-toggle';
import { PROFILE_TEXTS } from '../config/texts';
import { EmailStatusBadge } from './EmailStatusBadge';
import { EmailVerificationSection } from './EmailVerificationSection';
import { SupportRow } from './SupportRow';

export function ProfilePage() {
  const user = useAuthStore((state) => state.user);
  const signOut = useAuthStore((state) => state.signOut);

  return (
    <div className="flex max-w-md flex-col gap-6 lg:gap-8">
      <PageTitle>{PROFILE_TEXTS.PROFILE}</PageTitle>
      <div className="flex flex-wrap items-center gap-2">
        <p className="text-small text-fg-secondary">
          {PROFILE_TEXTS.PROFILE_EMAIL}: {user?.email}
        </p>
        {user === null ? null : <EmailStatusBadge isVerified={user.emailVerified} />}
      </div>
      {user === null || user.emailVerified ? null : <EmailVerificationSection email={user.email} />}
      <SupportRow role={user?.role} />
      <div className="flex items-center justify-between gap-4">
        <span>{PROFILE_TEXTS.PROFILE_THEME}</span>
        <ThemeToggle />
      </div>
      <div>
        <Button
          variant="secondary"
          icon={<SignOutIcon size={ICON_SIZE.MEDIUM} weight={ICON_WEIGHT} aria-hidden="true" />}
          onClick={() => void signOut()}
        >
          {PROFILE_TEXTS.SIGN_OUT}
        </Button>
      </div>
    </div>
  );
}
