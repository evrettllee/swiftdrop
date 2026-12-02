import type { ProfileResponse } from '../api/profile-api';
import type { useAvatarManager } from '../model/useAvatarManager';
import type { useEmailChangeFlow } from '../model/useEmailChangeFlow';
import type { useEndSessions } from '../model/useEndSessions';
import type { usePasswordAction } from '../model/usePasswordAction';
import { AvatarDialog } from './AvatarDialog';
import { AvatarViewerDialog } from './AvatarViewerDialog';
import { EmailChangeDialog } from './EmailChangeDialog';
import { EndSessionsDialog } from './EndSessionsDialog';
import { PasswordDialog } from './PasswordDialog';

type ProfileModalsProps = {
  headerData: {
    firstName: string;
    lastName: string;
    avatarUrl: string | null;
  } | null;
  profile: ProfileResponse | null;
  avatarManager: ReturnType<typeof useAvatarManager>;
  isAvatarViewerOpen: boolean;
  onCloseAvatarViewer: () => void;
  emailChange: ReturnType<typeof useEmailChangeFlow>;
  passwordAction: ReturnType<typeof usePasswordAction>;
  endSessions: ReturnType<typeof useEndSessions>;
};

export function ProfileModals({
  headerData,
  profile,
  avatarManager,
  isAvatarViewerOpen,
  onCloseAvatarViewer,
  emailChange,
  passwordAction,
  endSessions,
}: ProfileModalsProps) {
  return (
    <>
      {headerData === null ? null : (
        <>
          <AvatarDialog
            firstName={headerData.firstName}
            lastName={headerData.lastName}
            currentAvatarUrl={headerData.avatarUrl}
            manager={avatarManager}
          />
          <AvatarViewerDialog
            isOpen={isAvatarViewerOpen}
            avatarUrl={headerData.avatarUrl}
            onClose={onCloseAvatarViewer}
          />
        </>
      )}
      {profile === null ? null : (
        <>
          <EmailChangeDialog
            currentEmail={profile.email}
            hasPassword={profile.hasPassword}
            flow={emailChange}
          />
          <PasswordDialog
            email={profile.email}
            hasPassword={profile.hasPassword}
            action={passwordAction}
          />
          <EndSessionsDialog
            email={profile.email}
            hasPassword={profile.hasPassword}
            action={endSessions}
          />
        </>
      )}
    </>
  );
}
