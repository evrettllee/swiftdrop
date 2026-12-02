import { useState } from 'react';
import { CameraIcon } from '@phosphor-icons/react';
import { ICON_SIZE, ICON_WEIGHT } from '@/shared/config';
import { getInitials } from '@/shared/lib/format';
import { Avatar } from '@/shared/ui/avatar';
import { Button } from '@/shared/ui/button';
import { Tooltip } from '@/shared/ui/tooltip';
import { AVATAR_TEXTS } from '../config/avatar';

type ProfileIdentityHeaderProps = {
  firstName: string;
  lastName: string;
  email: string;
  avatarUrl: string | null;
  onEditAvatar: () => void;
  onViewAvatar: () => void;
};

export function ProfileIdentityHeader({
  firstName,
  lastName,
  email,
  avatarUrl,
  onEditAvatar,
  onViewAvatar,
}: ProfileIdentityHeaderProps) {
  const [loadedSrc, setLoadedSrc] = useState<string | null>(null);
  const [erroredSrc, setErroredSrc] = useState<string | null>(null);
  const fullName = `${firstName} ${lastName}`.trim();
  const initials = getInitials(firstName, lastName);
  const hasAvatar = avatarUrl !== null && avatarUrl !== '';
  const canView = hasAvatar && loadedSrc === avatarUrl && erroredSrc !== avatarUrl;

  const avatar = (
    <Avatar
      size="large"
      initials={initials}
      src={avatarUrl}
      onImageLoad={() => {
        setErroredSrc(null);
        setLoadedSrc(avatarUrl);
      }}
      onImageError={() => setErroredSrc(avatarUrl)}
    />
  );

  return (
    <div className="flex flex-wrap items-center justify-between gap-4">
      <div className="flex min-w-0 items-center gap-4">
        {canView ? (
          <Tooltip content={AVATAR_TEXTS.VIEW_PHOTO}>
            <button
              type="button"
              aria-label={AVATAR_TEXTS.VIEW_PHOTO}
              onClick={onViewAvatar}
              className="cursor-zoom-in rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            >
              {avatar}
            </button>
          </Tooltip>
        ) : (
          avatar
        )}
        <div className="flex min-w-0 flex-col gap-0.5">
          <p className="truncate text-heading-sm font-semibold">{fullName}</p>
          <span className="truncate text-small text-fg-secondary">{email}</span>
        </div>
      </div>
      <Button
        variant="secondary"
        icon={<CameraIcon size={ICON_SIZE.MEDIUM} weight={ICON_WEIGHT} aria-hidden="true" />}
        onClick={onEditAvatar}
      >
        {hasAvatar ? AVATAR_TEXTS.BUTTON_EDIT : AVATAR_TEXTS.BUTTON_ADD}
      </Button>
    </div>
  );
}
