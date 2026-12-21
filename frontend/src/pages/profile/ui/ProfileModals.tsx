import { ImageViewer } from '@/shared/ui/image-viewer';
import type { ProfileResponse } from '../api/profile-api';
import { AVATAR_TEXTS } from '../config/avatar';
import type { useAvatarManager } from '../model/useAvatarManager';
import type { useEmailChangeFlow } from '../model/useEmailChangeFlow';
import type { useEndSessions } from '../model/useEndSessions';
import type { usePasswordAction } from '../model/usePasswordAction';
import type { useSignInMethodsFlow } from '../model/useSignInMethodsFlow';
import { AvatarCropDialog } from './AvatarCropDialog';
import { DeleteAvatarDialog } from './DeleteAvatarDialog';
import { EmailChangeDialog } from './EmailChangeDialog';
import { EndSessionsDialog } from './EndSessionsDialog';
import { PasswordDialog } from './PasswordDialog';
import { SignInMethodDialog } from './SignInMethodDialog';

type ProfileModalsProps = {
  headerData: {
    firstName: string;
    lastName: string;
    avatarUrl: string | null;
  } | null;
  profile: ProfileResponse | null;
  avatarManager: ReturnType<typeof useAvatarManager>;
  onPickAnotherAvatar: () => void;
  isAvatarViewerOpen: boolean;
  onCloseAvatarViewer: () => void;
  emailChange: ReturnType<typeof useEmailChangeFlow>;
  passwordAction: ReturnType<typeof usePasswordAction>;
  endSessions: ReturnType<typeof useEndSessions>;
  signInMethods: ReturnType<typeof useSignInMethodsFlow>;
};

export function ProfileModals({
  headerData,
  profile,
  avatarManager,
  onPickAnotherAvatar,
  isAvatarViewerOpen,
  onCloseAvatarViewer,
  emailChange,
  passwordAction,
  endSessions,
  signInMethods,
}: ProfileModalsProps) {
  return (
    <>
      {headerData === null ? null : (
        <>
          <AvatarCropDialog manager={avatarManager} onSelectAnother={onPickAnotherAvatar} />
          <DeleteAvatarDialog
            isOpen={avatarManager.isDeleteConfirmOpen}
            isDeleting={avatarManager.isDeleting}
            errorMessage={avatarManager.deleteError}
            onCancel={avatarManager.closeDeleteConfirm}
            onConfirm={avatarManager.confirmDelete}
          />
          <ImageViewer
            isOpen={isAvatarViewerOpen}
            src={headerData.avatarUrl}
            shape="circle"
            title={AVATAR_TEXTS.CURRENT_ALT}
            alt={AVATAR_TEXTS.VIEW_ALT}
            closeLabel={AVATAR_TEXTS.CLOSE_VIEW}
            errorText={AVATAR_TEXTS.VIEW_LOAD_ERROR}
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
          <SignInMethodDialog email={profile.email} flow={signInMethods} />
        </>
      )}
    </>
  );
}
