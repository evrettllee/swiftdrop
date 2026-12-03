import { useState } from 'react';
import { SignOutIcon } from '@phosphor-icons/react';
import { openLogoutConfirm } from '@/features/session-logout';
import { ICON_SIZE, ICON_WEIGHT } from '@/shared/config';
import { buildAccountSectionTabs } from '@/shared/routes';
import { useAuthStore, useOnSessionChange } from '@/shared/session';
import { Button } from '@/shared/ui/button';
import { NavTabs } from '@/shared/ui/nav-tabs';
import { PageTitle } from '@/shared/ui/page-title';
import { PROFILE_TEXTS } from '../config/texts';
import { useAvatarManager } from '../model/useAvatarManager';
import { useEmailChangeFlow } from '../model/useEmailChangeFlow';
import { useEndSessions } from '../model/useEndSessions';
import { usePasswordAction } from '../model/usePasswordAction';
import { useProfileData } from '../model/useProfileData';
import { EmailVerificationSection } from './EmailVerificationSection';
import { ProfileContent } from './ProfileContent';
import { ProfileIdentityHeader } from './ProfileIdentityHeader';
import { ProfileModals } from './ProfileModals';
import { SupportRow } from './SupportRow';

export function ProfilePage() {
  const user = useAuthStore((state) => state.user);
  const { status, profile, errorMessage, reload, applyProfile } = useProfileData();
  const avatarManager = useAvatarManager({ onProfileUpdated: applyProfile });
  const [isAvatarViewerOpen, setIsAvatarViewerOpen] = useState(false);
  useOnSessionChange(() => setIsAvatarViewerOpen(false));
  const emailChange = useEmailChangeFlow({
    profile,
    onProfileUpdated: applyProfile,
    onPendingUpdated: (pending) => {
      if (profile !== null) {
        applyProfile({ ...profile, pendingEmailChange: pending });
      }
    },
  });
  const passwordAction = usePasswordAction({
    hasPassword: profile?.hasPassword ?? true,
    onProfileUpdated: applyProfile,
  });
  const endSessions = useEndSessions();
  const headerData = profile ?? user;
  const hasAvatarUrl = Boolean(headerData?.avatarUrl);

  return (
    <div className="flex flex-col gap-6 lg:gap-8">
      <PageTitle>{PROFILE_TEXTS.PROFILE}</PageTitle>
      {user === null ? null : (
        <NavTabs
          className="lg:hidden"
          label={PROFILE_TEXTS.TABS_LABEL}
          tabs={buildAccountSectionTabs(user.role, 'profile')}
        />
      )}
      {headerData === null ? null : (
        <ProfileIdentityHeader
          firstName={headerData.firstName}
          lastName={headerData.lastName}
          email={headerData.email}
          avatarUrl={headerData.avatarUrl}
          onEditAvatar={avatarManager.openDialog}
          onViewAvatar={() => setIsAvatarViewerOpen(true)}
        />
      )}
      {headerData === null || headerData.emailVerified ? null : (
        <EmailVerificationSection email={headerData.email} />
      )}
      <ProfileContent
        status={status}
        profile={profile}
        errorMessage={errorMessage}
        isCancellingPendingEmail={emailChange.isCancelling}
        onRetry={reload}
        onProfileUpdated={applyProfile}
        onOpenEmailChange={emailChange.openDialog}
        onCancelPendingEmail={() => void emailChange.cancelPending()}
        onOpenPasswordDialog={passwordAction.openDialog}
        onOpenEndSessionsDialog={endSessions.openDialog}
      />
      <SupportRow role={user?.role} />
      <div>
        <Button
          variant="secondary"
          icon={<SignOutIcon size={ICON_SIZE.MEDIUM} weight={ICON_WEIGHT} aria-hidden="true" />}
          onClick={(event) => openLogoutConfirm(event.currentTarget)}
        >
          {PROFILE_TEXTS.SIGN_OUT}
        </Button>
      </div>
      <ProfileModals
        headerData={headerData}
        profile={profile}
        avatarManager={avatarManager}
        isAvatarViewerOpen={isAvatarViewerOpen && hasAvatarUrl}
        onCloseAvatarViewer={() => setIsAvatarViewerOpen(false)}
        emailChange={emailChange}
        passwordAction={passwordAction}
        endSessions={endSessions}
      />
    </div>
  );
}
