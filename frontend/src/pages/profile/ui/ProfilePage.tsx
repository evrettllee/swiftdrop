import { useRef, useState } from 'react';
import { SignOutIcon } from '@phosphor-icons/react';
import { openLogoutConfirm } from '@/features/session-logout';
import { ICON_SIZE, ICON_WEIGHT } from '@/shared/config';
import { useAuthStore, useOnSessionChange } from '@/shared/session';
import { Button } from '@/shared/ui/button';
import { PROFILE_TEXTS } from '../config/texts';
import { useAvatarManager } from '../model/useAvatarManager';
import { useEmailChangeFlow } from '../model/useEmailChangeFlow';
import { useEndSessions } from '../model/useEndSessions';
import { usePasswordAction } from '../model/usePasswordAction';
import { useProfileData } from '../model/useProfileData';
import { useSignInMethodsFlow } from '../model/useSignInMethodsFlow';
import { ProfileContent } from './ProfileContent';
import { ProfileIdentitySection } from './ProfileIdentitySection';
import { ProfileModals } from './ProfileModals';
import { SupportRow } from './SupportRow';

export function ProfilePage() {
  const user = useAuthStore((state) => state.user);
  const { status, profile, errorMessage, reload, applyProfile } = useProfileData();
  const avatarManager = useAvatarManager({ onProfileUpdated: applyProfile });
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isAvatarViewerOpen, setIsAvatarViewerOpen] = useState(false);
  useOnSessionChange(() => setIsAvatarViewerOpen(false));
  const emailChange = useEmailChangeFlow({
    profile,
    onProfileUpdated: applyProfile,
    onPendingUpdated: (pending) =>
      profile !== null && applyProfile({ ...profile, pendingEmailChange: pending }),
  });
  const passwordAction = usePasswordAction({
    hasPassword: profile?.hasPassword ?? true,
    onProfileUpdated: applyProfile,
  });
  const endSessions = useEndSessions();
  const signInMethods = useSignInMethodsFlow({ profile, onProfileUpdated: applyProfile });
  const headerData = profile ?? user;
  const openAvatarPicker = () => {
    if (!avatarManager.isUploading && !avatarManager.isDeleting && !avatarManager.isPreparing) {
      avatarManager.clearValidationError();
      fileInputRef.current?.click();
    }
  };

  return (
    <div className="flex flex-col gap-6 lg:gap-8">
      <ProfileIdentitySection
        user={user}
        headerData={headerData}
        fileInputRef={fileInputRef}
        avatarManager={avatarManager}
        onPickAvatar={openAvatarPicker}
        onViewAvatar={() => setIsAvatarViewerOpen(true)}
      />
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
        onConnectProvider={signInMethods.openConnect}
        onDisconnectProvider={signInMethods.openDisconnect}
      />
      <SupportRow role={user?.role} />
      <div className="lg:hidden">
        <Button
          variant="secondary"
          fullWidth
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
        onPickAnotherAvatar={openAvatarPicker}
        isAvatarViewerOpen={isAvatarViewerOpen && Boolean(headerData?.avatarUrl)}
        onCloseAvatarViewer={() => setIsAvatarViewerOpen(false)}
        emailChange={emailChange}
        passwordAction={passwordAction}
        endSessions={endSessions}
        signInMethods={signInMethods}
      />
    </div>
  );
}
