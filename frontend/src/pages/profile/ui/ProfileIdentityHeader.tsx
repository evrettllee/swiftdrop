import { useState } from 'react';
import { CameraIcon, TrashIcon } from '@phosphor-icons/react';
import { ICON_SIZE, ICON_WEIGHT } from '@/shared/config';
import { getInitials } from '@/shared/lib/format';
import { Avatar } from '@/shared/ui/avatar';
import { Button } from '@/shared/ui/button';
import { InlineAlert } from '@/shared/ui/inline-alert';
import { Tooltip } from '@/shared/ui/tooltip';
import { TruncatedText } from '@/shared/ui/truncated-text';
import { AVATAR_TEXTS } from '../config/avatar';

type ProfileIdentityHeaderProps = {
  firstName: string;
  lastName: string;
  email: string;
  avatarUrl: string | null;
  isPreparingAvatar: boolean;
  isBusyAvatar: boolean;
  avatarError: string | null;
  onPickAvatar: () => void;
  onRequestDeleteAvatar: () => void;
  onViewAvatar: () => void;
};

export function ProfileIdentityHeader({
  firstName,
  lastName,
  email,
  avatarUrl,
  isPreparingAvatar,
  isBusyAvatar,
  avatarError,
  onPickAvatar,
  onRequestDeleteAvatar,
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
    <div className="flex flex-col gap-3">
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
            <TruncatedText as="p" text={fullName} className="text-heading-sm font-semibold" />
            <TruncatedText text={email} className="text-small text-fg-secondary" />
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="secondary"
            loading={isPreparingAvatar}
            disabled={isBusyAvatar}
            icon={<CameraIcon size={ICON_SIZE.MEDIUM} weight={ICON_WEIGHT} aria-hidden="true" />}
            onClick={onPickAvatar}
          >
            {hasAvatar ? AVATAR_TEXTS.BUTTON_EDIT : AVATAR_TEXTS.BUTTON_ADD}
          </Button>
          {hasAvatar ? (
            <Button
              variant="text"
              disabled={isBusyAvatar || isPreparingAvatar}
              icon={<TrashIcon size={ICON_SIZE.MEDIUM} weight={ICON_WEIGHT} aria-hidden="true" />}
              onClick={onRequestDeleteAvatar}
            >
              {AVATAR_TEXTS.DELETE}
            </Button>
          ) : null}
        </div>
      </div>
      {avatarError === null ? null : <InlineAlert variant="error">{avatarError}</InlineAlert>}
    </div>
  );
}
