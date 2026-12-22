import { MapPinIcon } from '@phosphor-icons/react';
import { memo } from 'react';
import { Link } from 'react-router';
import { CourierQuickView, CourierRatingBadge } from '@/entities/courier';
import { ICON_SIZE, ICON_WEIGHT } from '@/shared/config';
import { getNameInitials } from '@/shared/lib/format';
import { getManagerOrderPath } from '@/shared/routes';
import { Avatar } from '@/shared/ui/avatar';
import { Button } from '@/shared/ui/button';
import { TableCell, TableRow } from '@/shared/ui/table';
import { Tooltip } from '@/shared/ui/tooltip';
import { TruncatedText } from '@/shared/ui/truncated-text';
import { WORKSPACE_TEXTS } from '../config/workspace-texts';
import { type LiveCourier, pointOf } from '../lib/courier-state';
import { orderLinkOf, stateText } from '../lib/courier-view';
import { CourierActivityCell, CourierPhoneCell, CourierVehicleCell } from './CourierTableCells';
import { StateMark } from './StateMark';

type CourierTableRowProps = {
  courier: LiveCourier;
  now: number;
  isSelected: boolean;
  onShowOnMap: (courierId: number) => void;
};

export const CourierTableRow = memo(function CourierTableRow({
  courier,
  now,
  isSelected,
  onShowOnMap,
}: CourierTableRowProps) {
  const order = orderLinkOf(courier);
  const point = pointOf(courier);
  const hasRating = courier.ratingAverage !== null && courier.ratingCount > 0;

  return (
    <TableRow isSelected={isSelected}>
      <TableCell className="max-w-40">
        <CourierQuickView
          courierId={courier.courierId}
          name={courier.name}
          avatarUrl={courier.avatarUrl}
          vehicleType={courier.vehicleType}
          phone={courier.phone}
          ratingAverage={courier.ratingAverage}
          ratingCount={courier.ratingCount}
          triggerClassName="-m-1 flex w-full max-w-38 items-center gap-2 p-1"
        >
          <Avatar src={courier.avatarUrl} initials={getNameInitials(courier.name)} size="small" />
          <TruncatedText text={courier.name} className="min-w-0 font-semibold text-fg" />
        </CourierQuickView>
      </TableCell>
      <TableCell className="whitespace-nowrap">
        <CourierPhoneCell phone={courier.phone} />
      </TableCell>
      <TableCell>
        <CourierVehicleCell vehicleType={courier.vehicleType} />
      </TableCell>
      <TableCell className="whitespace-nowrap">
        <StateMark state={courier.state} text={stateText(courier, now)} />
      </TableCell>
      <TableCell className="whitespace-nowrap">
        {hasRating ? (
          <CourierRatingBadge
            ratingAverage={courier.ratingAverage}
            ratingCount={courier.ratingCount}
          />
        ) : (
          <span className="text-fg-muted">{WORKSPACE_TEXTS.NO_RATING}</span>
        )}
      </TableCell>
      <TableCell className="max-w-32 leading-snug">
        {order === null ? (
          <span className="text-fg-muted">{WORKSPACE_TEXTS.NO_ORDER}</span>
        ) : (
          <Link to={getManagerOrderPath(order.orderId)} className="text-accent hover:underline">
            {order.text}
          </Link>
        )}
      </TableCell>
      <TableCell className="whitespace-nowrap">
        <CourierActivityCell seenAt={courier.seenAt} now={now} />
      </TableCell>
      <TableCell className="whitespace-nowrap">
        <Tooltip content={WORKSPACE_TEXTS.NO_LOCATION_HINT} enabled={point === null}>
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
      </TableCell>
    </TableRow>
  );
});
