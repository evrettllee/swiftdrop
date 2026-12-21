import type { ComponentType, ReactNode } from 'react';
import type { IconProps } from '@phosphor-icons/react';
import { ICON_SIZE, ICON_WEIGHT } from '@/shared/config';
import { Avatar } from '@/shared/ui/avatar';

export type QuickViewDetail = {
  id: string;
  icon: ComponentType<IconProps>;
  label: string;
  value: string;
};

type QuickViewBodyProps = {
  name: string;
  initials: string;
  roleLabel: string;
  avatarUrl: string | null;
  isPhotoOpenable: boolean;
  identityMeta?: ReactNode;
  details: readonly QuickViewDetail[];
  onOpenPhoto: () => void;
  onAvatarError: () => void;
  renderAvatar: (props: {
    initials: string;
    src: string | null;
    alt?: string;
    onImageError?: () => void;
  }) => ReactNode;
};

const PHOTO_OPEN_LABEL = 'Открыть фотографию';

export function QuickViewDetails({ details }: { details: readonly QuickViewDetail[] }) {
  if (details.length === 0) {
    return null;
  }

  return (
    <dl className="flex flex-col gap-3 border-t border-border pt-3">
      {details.map(({ id, icon: Icon, label, value }) => (
        <div key={id} className="flex min-w-0 items-start gap-2.5">
          <Icon
            size={ICON_SIZE.SMALL}
            weight={ICON_WEIGHT}
            aria-hidden="true"
            className="mt-0.5 shrink-0 text-fg-secondary"
          />
          <div className="flex min-w-0 flex-1 flex-col">
            <dt className="text-caption text-fg-secondary">{label}</dt>
            <dd className="min-w-0 break-words text-small text-fg tabular-nums">{value}</dd>
          </div>
        </div>
      ))}
    </dl>
  );
}

export function QuickViewIdentity({
  name,
  initials,
  roleLabel,
  avatarUrl,
  isPhotoOpenable,
  identityMeta,
  onOpenPhoto,
  onAvatarError,
  renderAvatar,
}: Omit<QuickViewBodyProps, 'details'>) {
  const avatarNode = renderAvatar({
    initials,
    src: avatarUrl,
    alt: isPhotoOpenable ? name : undefined,
    onImageError: onAvatarError,
  });

  return (
    <div className="flex min-w-0 items-start gap-3">
      {isPhotoOpenable ? (
        <button
          type="button"
          onClick={onOpenPhoto}
          aria-label={`${PHOTO_OPEN_LABEL}: ${name}`}
          className="shrink-0 cursor-pointer rounded-full outline-none transition-opacity hover:opacity-90 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-surface"
        >
          {avatarNode}
        </button>
      ) : (
        avatarNode
      )}
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <p className="break-words text-heading-sm font-semibold text-fg">{name}</p>
        <p className="text-small text-fg-secondary">{roleLabel}</p>
        {identityMeta ? (
          <div className="mt-1 flex min-w-0 flex-col gap-0.5">{identityMeta}</div>
        ) : null}
      </div>
    </div>
  );
}

export function QuickViewBody(props: {
  name: string;
  initials: string;
  roleLabel: string;
  avatarUrl: string | null;
  identityMeta?: ReactNode;
  details: readonly QuickViewDetail[];
  actions?: ReactNode;
  isDesktop: boolean;
  onOpenPhoto: () => void;
  onAvatarError: () => void;
}) {
  return (
    <div className="flex min-w-0 flex-col gap-3">
      <QuickViewIdentity
        name={props.name}
        initials={props.initials}
        roleLabel={props.roleLabel}
        avatarUrl={props.avatarUrl}
        isPhotoOpenable={props.avatarUrl !== null}
        identityMeta={props.identityMeta}
        onOpenPhoto={props.onOpenPhoto}
        onAvatarError={props.onAvatarError}
        renderAvatar={({ initials, src, alt, onImageError }) => (
          <Avatar
            key={src ?? 'initials'}
            size="large"
            initials={initials}
            src={src}
            alt={alt}
            onImageError={onImageError}
          />
        )}
      />
      <QuickViewDetails details={props.details} />
      {props.isDesktop && props.actions ? (
        <div className="flex flex-wrap gap-2 border-t border-border pt-3">{props.actions}</div>
      ) : null}
    </div>
  );
}
