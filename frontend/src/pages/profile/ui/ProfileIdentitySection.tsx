import type { ChangeEvent, RefObject } from 'react';
import { buildAccountSectionTabs } from '@/shared/routes';
import type { AuthUser } from '@/shared/session';
import { NavTabs } from '@/shared/ui/nav-tabs';
import { PageTitle } from '@/shared/ui/page-title';
import { AVATAR_INPUT_ACCEPT, AVATAR_TEXTS } from '../config/avatar';
import { PROFILE_TEXTS } from '../config/texts';
import type { useAvatarManager } from '../model/useAvatarManager';
import { EmailVerificationSection } from './EmailVerificationSection';
import { ProfileIdentityHeader } from './ProfileIdentityHeader';

type ProfileIdentitySectionProps = {
  user: AuthUser | null;
  headerData: Pick<
    AuthUser,
    'firstName' | 'lastName' | 'email' | 'avatarUrl' | 'emailVerified'
  > | null;
  fileInputRef: RefObject<HTMLInputElement | null>;
  avatarManager: ReturnType<typeof useAvatarManager>;
  onPickAvatar: () => void;
  onViewAvatar: () => void;
};

export function ProfileIdentitySection({
  user,
  headerData,
  fileInputRef,
  avatarManager,
  onPickAvatar,
  onViewAvatar,
}: ProfileIdentitySectionProps) {
  const isBusyAvatar = avatarManager.isUploading || avatarManager.isDeleting;
  const onAvatarInputChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0] ?? null;
    event.target.value = '';
    avatarManager.selectFile(file);
  };

  return (
    <>
      <PageTitle>{PROFILE_TEXTS.PROFILE}</PageTitle>
      {user === null ? null : (
        <NavTabs
          className="lg:hidden"
          label={PROFILE_TEXTS.TABS_LABEL}
          tabs={buildAccountSectionTabs(user.role, 'profile')}
        />
      )}
      <input
        ref={fileInputRef}
        type="file"
        accept={AVATAR_INPUT_ACCEPT}
        onChange={onAvatarInputChange}
        className="sr-only"
        aria-label={AVATAR_TEXTS.SELECT_FILE}
      />
      {headerData === null ? null : (
        <ProfileIdentityHeader
          firstName={headerData.firstName}
          lastName={headerData.lastName}
          email={headerData.email}
          avatarUrl={headerData.avatarUrl}
          isPreparingAvatar={avatarManager.isPreparing}
          isBusyAvatar={isBusyAvatar}
          avatarError={avatarManager.isCropOpen ? null : avatarManager.validationError}
          onPickAvatar={onPickAvatar}
          onRequestDeleteAvatar={avatarManager.openDeleteConfirm}
          onViewAvatar={onViewAvatar}
        />
      )}
      {headerData === null || headerData.emailVerified ? null : (
        <EmailVerificationSection email={headerData.email} />
      )}
    </>
  );
}
