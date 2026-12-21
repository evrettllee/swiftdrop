import { MapPinIcon } from '@phosphor-icons/react';
import { memo } from 'react';
import { Link } from 'react-router';
import { CourierRatingBadge } from '@/entities/courier';
import { COLOR_TRANSITION_CLASS, ICON_SIZE, ICON_WEIGHT } from '@/shared/config';
import { joinClassNames } from '@/shared/lib/class-names';
import { getNameInitials } from '@/shared/lib/format';
import { getManagerOrderPath } from '@/shared/routes';
import { Avatar } from '@/shared/ui/avatar';
import { Button } from '@/shared/ui/button';
import { Tooltip } from '@/shared/ui/tooltip';
import { TruncatedText } from '@/shared/ui/truncated-text';
import { type LiveCourier, pointOf } from '../lib/courier-state';
import { orderLinkOf, positionAgo, stateText } from '../lib/courier-view';
import { vehicleLabel } from '../lib/vehicle';
import { WORKSPACE_TEXTS } from '../config/workspace-texts';
import { StateMark } from './StateMark';

type CourierRowProps = {
  courier: LiveCourier;
  now: number;
  isSelected: boolean;
  onSelect: (courierId: number) => void;
  onShowOnMap?: (courierId: number) => void;
};

function areCourierRowPropsEqual(prev: CourierRowProps, next: CourierRowProps): boolean {
  const a = prev.courier;
  const b = next.courier;

  return (
    prev.now === next.now &&
    prev.isSelected === next.isSelected &&
    prev.onSelect === next.onSelect &&
    prev.onShowOnMap === next.onShowOnMap &&
    a.courierId === b.courierId &&
    a.name === b.name &&
    a.avatarUrl === b.avatarUrl &&
    a.vehicleType === b.vehicleType &&
    a.state === b.state &&
    a.lat === b.lat &&
    a.lng === b.lng &&
    a.seenAt === b.seenAt &&
    a.ratingAverage === b.ratingAverage &&
    a.ratingCount === b.ratingCount &&
    a.openOfferOrderId === b.openOfferOrderId &&
    a.activeOrder?.orderId === b.activeOrder?.orderId &&
    a.activeOrder?.status === b.activeOrder?.status
  );
}

export const CourierRow = memo(function CourierRow({
  courier,
  now,
  isSelected,
  onSelect,
  onShowOnMap,
}: CourierRowProps) {
  const order = orderLinkOf(courier);
  const position = positionAgo(courier, now);
  const point = pointOf(courier);

  return (
    <li
      className={joinClassNames(
        'flex flex-col rounded-md',
        COLOR_TRANSITION_CLASS,
        isSelected ? 'bg-selected' : 'hover:bg-surface-muted',
      )}
    >
      <button
        type="button"
        aria-pressed={isSelected}
        onClick={() => onSelect(courier.courierId)}
        className="flex min-h-14 w-full items-center gap-3 rounded-md p-2 text-start"
      >
        <Avatar src={courier.avatarUrl} initials={getNameInitials(courier.name)} size="small" />
        <span className="flex min-w-0 flex-1 flex-col">
          <TruncatedText text={courier.name} className="leading-5" />
          <TruncatedText
            text={vehicleLabel(courier.vehicleType)}
            className="text-small leading-5 text-fg-secondary"
          />
        </span>
        <StateMark state={courier.state} text={stateText(courier, now)} />
      </button>
      <div className="flex flex-wrap items-center justify-between gap-2 px-2 pb-2 text-caption text-fg-secondary">
        <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
          <CourierRatingBadge
            ratingAverage={courier.ratingAverage}
            ratingCount={courier.ratingCount}
          />
          {order === null ? null : (
            <Link
              to={getManagerOrderPath(order.orderId)}
              className="rounded-sm font-medium text-accent hover:underline"
            >
              {order.text}
            </Link>
          )}
          <span className="tabular-nums">
            {position === null
              ? WORKSPACE_TEXTS.NO_LOCATION
              : WORKSPACE_TEXTS.positionUpdated(position)}
          </span>
        </div>
        {onShowOnMap === undefined ? null : (
          <Tooltip
            content={WORKSPACE_TEXTS.NO_LOCATION_HINT}
            enabled={point === null}
            className="ms-auto"
          >
            <span>
              <Button
                variant="text"
                size="compact"
                disabled={point === null}
                aria-label={WORKSPACE_TEXTS.ON_MAP}
                icon={<MapPinIcon size={ICON_SIZE.SMALL} weight={ICON_WEIGHT} aria-hidden="true" />}
                onClick={() => onShowOnMap(courier.courierId)}
              >
                {WORKSPACE_TEXTS.ON_MAP}
              </Button>
            </span>
          </Tooltip>
        )}
      </div>
    </li>
  );
}, areCourierRowPropsEqual);
