import { PhoneIcon, XIcon } from '@phosphor-icons/react';
import { type ReactNode, useState } from 'react';
import { Link } from 'react-router';
import { CourierRatingBadge } from '@/entities/courier';
import { ICON_SIZE, ICON_WEIGHT } from '@/shared/config';
import { buildTelHref, getNameInitials } from '@/shared/lib/format';
import { getManagerOrderPath } from '@/shared/routes';
import { Avatar } from '@/shared/ui/avatar';
import { LinkButton } from '@/shared/ui/button';
import { IconButton, OutlineIconLink } from '@/shared/ui/icon-button';
import { IMAGE_VIEWER_SHAPE, ImageViewer } from '@/shared/ui/image-viewer';
import { TruncatedText } from '@/shared/ui/truncated-text';
import { CARD_TEXTS } from '../config/texts';
import type { LiveCourier } from '../lib/courier-state';
import { etaMinutes, orderLinkOf, positionAgo, stateLabel } from '../lib/courier-view';
import { vehicleLabel } from '../lib/vehicle';
import { StateMark } from './StateMark';

const PHOTO_OPEN_LABEL = 'Открыть фотографию';
const PHOTO_ERROR_TEXT = 'Не удалось загрузить фотографию';

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-4 text-small">
      <dt className="text-fg-secondary">{label}</dt>
      <dd className="text-end font-semibold tabular-nums">{children}</dd>
    </div>
  );
}

function CourierCardAvatar({
  courier,
}: {
  courier: Pick<LiveCourier, 'courierId' | 'name' | 'avatarUrl'>;
}) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const [openKey, setOpenKey] = useState<string | null>(null);
  const photoSrc =
    courier.avatarUrl !== null && courier.avatarUrl !== '' && failedSrc !== courier.avatarUrl
      ? courier.avatarUrl
      : null;
  const viewerKey = photoSrc === null ? null : `${courier.courierId}:${photoSrc}`;
  const isViewerOpen = viewerKey !== null && openKey === viewerKey;
  const avatar = (
    <Avatar
      key={photoSrc ?? 'initials'}
      src={photoSrc}
      initials={getNameInitials(courier.name)}
      alt={photoSrc === null ? undefined : courier.name}
      onImageError={() => setFailedSrc(courier.avatarUrl)}
    />
  );

  return (
    <>
      {photoSrc === null ? (
        avatar
      ) : (
        <button
          type="button"
          aria-label={`${PHOTO_OPEN_LABEL}: ${courier.name}`}
          onClick={(event) => {
            event.stopPropagation();
            setOpenKey(viewerKey);
          }}
          className="shrink-0 cursor-pointer rounded-full outline-none transition-opacity hover:opacity-90 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-surface"
        >
          {avatar}
        </button>
      )}
      {isViewerOpen && photoSrc !== null ? (
        <ImageViewer
          isOpen
          src={photoSrc}
          alt={courier.name}
          title={courier.name}
          shape={IMAGE_VIEWER_SHAPE.ORIGINAL}
          errorText={PHOTO_ERROR_TEXT}
          onClose={() => setOpenKey(null)}
        />
      ) : null}
    </>
  );
}

type CourierCardProps = {
  courier: LiveCourier;
  now: number;
  eta: Date | null;
  onClose: () => void;
};

export function CourierCard({ courier, now, eta, onClose }: CourierCardProps) {
  const order = orderLinkOf(courier);
  const position = positionAgo(courier, now);
  const telHref = courier.phone === null ? null : buildTelHref(courier.phone);

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-3">
        <CourierCardAvatar courier={courier} />
        <div className="flex min-w-0 flex-1 flex-col">
          <TruncatedText text={courier.name} className="font-semibold" />
          <TruncatedText
            text={vehicleLabel(courier.vehicleType)}
            className="text-small text-fg-secondary"
          />
          <CourierRatingBadge
            ratingAverage={courier.ratingAverage}
            ratingCount={courier.ratingCount}
          />
        </div>
        <IconButton aria-label={CARD_TEXTS.CLOSE} onClick={onClose} className="-me-3 shrink-0">
          <XIcon size={ICON_SIZE.MEDIUM} weight={ICON_WEIGHT} aria-hidden="true" />
        </IconButton>
      </div>
      <dl className="flex flex-col gap-2">
        <Fact label={CARD_TEXTS.STATE}>
          <StateMark state={courier.state} text={stateLabel(courier.state)} />
        </Fact>
        {order === null ? null : (
          <Fact label={CARD_TEXTS.ORDER}>
            <Link
              to={getManagerOrderPath(order.orderId)}
              className="rounded-sm text-accent hover:underline"
            >
              {order.text}
            </Link>
          </Fact>
        )}
        {eta === null || courier.activeOrder === null ? null : (
          <Fact label={CARD_TEXTS.TO_RECIPIENT}>{CARD_TEXTS.eta(etaMinutes(eta, now))}</Fact>
        )}
        {position === null ? null : <Fact label={CARD_TEXTS.POSITION}>{position}</Fact>}
      </dl>
      <div className="flex gap-2">
        {telHref === null ? null : (
          <OutlineIconLink href={telHref} aria-label={CARD_TEXTS.CALL}>
            <PhoneIcon size={ICON_SIZE.MEDIUM} weight={ICON_WEIGHT} aria-hidden="true" />
          </OutlineIconLink>
        )}
        {order === null ? null : (
          <div className="flex-1">
            <LinkButton variant="secondary" fullWidth to={getManagerOrderPath(order.orderId)}>
              {CARD_TEXTS.OPEN_ORDER}
            </LinkButton>
          </div>
        )}
      </div>
    </div>
  );
}
