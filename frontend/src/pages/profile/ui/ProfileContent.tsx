import { ROLE } from '@/shared/session';
import { Button } from '@/shared/ui/button';
import { InlineAlert } from '@/shared/ui/inline-alert';
import { Skeleton } from '@/shared/ui/skeleton';
import type { ProfileResponse } from '../api/profile-api';
import { PROFILE_TEXTS } from '../config/texts';
import { PROFILE_LOAD_STATUS, type ProfileLoadStatus } from '../model/useProfileData';
import { AccountSecurityCard } from './AccountSecurityCard';
import { CourierSummaryCard } from './CourierSummaryCard';
import { PersonalInfoCard } from './PersonalInfoCard';

type ProfileContentProps = {
  status: ProfileLoadStatus;
  profile: ProfileResponse | null;
  errorMessage: string | null;
  isCancellingPendingEmail: boolean;
  onRetry: () => void;
  onProfileUpdated: (next: ProfileResponse) => void;
  onOpenEmailChange: () => void;
  onCancelPendingEmail: () => void;
  onOpenPasswordDialog: () => void;
  onOpenEndSessionsDialog: () => void;
};

export function ProfileContent({
  status,
  profile,
  errorMessage,
  isCancellingPendingEmail,
  onRetry,
  onProfileUpdated,
  onOpenEmailChange,
  onCancelPendingEmail,
  onOpenPasswordDialog,
  onOpenEndSessionsDialog,
}: ProfileContentProps) {
  if (status === PROFILE_LOAD_STATUS.LOADING) {
    return (
      <div className="flex flex-col gap-4">
        <Skeleton className="h-56 w-full rounded-xl" />
        <Skeleton className="h-36 w-full rounded-xl" />
      </div>
    );
  }
  if (status === PROFILE_LOAD_STATUS.ERROR) {
    return (
      <InlineAlert variant="error" title={PROFILE_TEXTS.LOAD_ERROR_TITLE}>
        <div className="flex flex-col gap-3">
          {errorMessage === null ? null : <p>{errorMessage}</p>}
          <div>
            <Button variant="secondary" onClick={onRetry}>
              {PROFILE_TEXTS.RETRY}
            </Button>
          </div>
        </div>
      </InlineAlert>
    );
  }
  if (profile === null) {
    return null;
  }

  return (
    <>
      <PersonalInfoCard
        profile={profile}
        isCancellingPendingEmail={isCancellingPendingEmail}
        onProfileUpdated={onProfileUpdated}
        onOpenEmailChange={onOpenEmailChange}
        onCancelPendingEmail={onCancelPendingEmail}
      />
      {profile.role === ROLE.COURIER ? <CourierSummaryCard /> : null}
      <AccountSecurityCard
        hasPassword={profile.hasPassword}
        emailVerified={profile.emailVerified}
        oauthProviders={profile.oauthProviders}
        onOpenPasswordDialog={onOpenPasswordDialog}
        onOpenEndSessionsDialog={onOpenEndSessionsDialog}
      />
    </>
  );
}
