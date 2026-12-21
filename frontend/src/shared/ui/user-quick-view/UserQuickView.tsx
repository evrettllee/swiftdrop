import type { ReactNode } from 'react';
import { DESKTOP_MEDIA_QUERY } from '@/shared/config';
import { joinClassNames } from '@/shared/lib/class-names';
import { useMediaQuery } from '@/shared/lib/dom';
import { Dialog } from '@/shared/ui/dialog';
import { IMAGE_VIEWER_SHAPE, ImageViewer } from '@/shared/ui/image-viewer';
import { POPOVER_ALIGN, POPOVER_KIND, Popover, type PopoverAlign } from '@/shared/ui/popover';
import { QuickViewBody, type QuickViewDetail } from './QuickViewContent';
import { useQuickViewState } from './useQuickViewState';

export type UserQuickViewProps = {
  name: string;
  initials: string;
  roleLabel: string;
  avatarUrl: string | null;
  participantKey?: string;
  triggerLabel?: string;
  align?: PopoverAlign;
  identityMeta?: ReactNode;
  details?: readonly QuickViewDetail[];
  actions?: ReactNode;
  triggerClassName?: string;
  children: ReactNode;
};

const PHOTO_ERROR_TEXT = 'Не удалось загрузить фотографию';
const TRIGGER_BASE_CLASS =
  'cursor-pointer rounded-md text-start outline-none transition-colors hover:bg-surface-hover focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-surface';

function QuickViewPhotoViewer(props: {
  isOpen: boolean;
  src: string | null;
  name: string;
  onClose: () => void;
}) {
  if (!props.isOpen || props.src === null) {
    return null;
  }

  return (
    <ImageViewer
      isOpen={props.isOpen}
      src={props.src}
      alt={props.name}
      title={props.name}
      shape={IMAGE_VIEWER_SHAPE.ORIGINAL}
      errorText={PHOTO_ERROR_TEXT}
      onClose={props.onClose}
    />
  );
}

export function UserQuickView(props: UserQuickViewProps) {
  const { name, initials, roleLabel, avatarUrl, participantKey, triggerLabel } = props;
  const { align = POPOVER_ALIGN.START, identityMeta, details = [], actions } = props;
  const isDesktop = useMediaQuery(DESKTOP_MEDIA_QUERY);
  const state = useQuickViewState(avatarUrl, participantKey);
  const label = triggerLabel ?? `${roleLabel}: ${name}`;
  const triggerClass = joinClassNames(TRIGGER_BASE_CLASS, props.triggerClassName ?? '');
  const body = (
    <QuickViewBody
      name={name}
      initials={initials}
      roleLabel={roleLabel}
      avatarUrl={state.resolvedAvatar}
      identityMeta={identityMeta}
      details={details}
      actions={actions}
      isDesktop={isDesktop}
      onOpenPhoto={state.openViewer}
      onAvatarError={state.markAvatarFailed}
    />
  );
  const viewer = (
    <QuickViewPhotoViewer
      isOpen={state.isViewerOpen}
      src={state.resolvedAvatar}
      name={name}
      onClose={state.closeViewer}
    />
  );

  if (isDesktop) {
    return (
      <>
        <Popover
          isOpen={state.isOpen}
          onOpenChange={state.setOpen}
          label={label}
          align={align}
          kind={POPOVER_KIND.DIALOG}
          isDismissDisabled={state.isViewerOpen}
          panelClassName="w-88 max-w-[calc(100vw-1rem)] p-4"
          trigger={(p) => (
            <button {...p} type="button" aria-label={label} className={triggerClass}>
              {props.children}
            </button>
          )}
        >
          {body}
        </Popover>
        {viewer}
      </>
    );
  }

  return (
    <>
      <button
        type="button"
        aria-expanded={state.isOpen}
        aria-haspopup="dialog"
        aria-label={label}
        onClick={() => state.setOpen(true)}
        className={triggerClass}
      >
        {props.children}
      </button>
      <Dialog
        isOpen={state.isOpen}
        onClose={() => state.setOpen(false)}
        title={roleLabel}
        actions={actions}
      >
        {body}
      </Dialog>
      {viewer}
    </>
  );
}
